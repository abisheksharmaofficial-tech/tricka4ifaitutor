import { jsPDF } from 'jspdf';
import type { ChatMessage, QuizAttempt, TutorMode } from '../types';

export interface ExportPayload {
  mode: TutorMode;
  currentStep: number;
  currentLevel?: number;
  moduleTitle?: string;
  studentName?: string;
  lessonNotes?: string;
  lessonNotesFilename?: string;
  latestHtmlCode: string;
  messages: ChatMessage[];
  inlineQuizAnswers?: Record<string, number>;
  quizHistory: QuizAttempt[];
}

function stripInternalTags(raw: string): string {
  return String(raw || '')
    .replace(/<action\b[^>]*>[\s\S]*?<\/action>/gi, '')
    .replace(/<quiz\b[^>]*>[\s\S]*?<\/quiz>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildLessonMarkdown(data: ExportPayload): string {
  const exportedAt = new Date().toLocaleString();
  const lvl = typeof data.currentLevel === 'number' ? data.currentLevel : data.currentStep;
  const lines: string[] = [
    '# TRICK A4IF CYBER TEAM — HTML5 Lesson Notes & Chat Export',
    '',
    `- **Tutor:** CYBER AI Tutor (TRICK A4IF CYBER TEAM · Founder: Arif)`,
    data.studentName ? `- **Student:** ${data.studentName}` : '',
    `- **Lesson:** Level ${lvl}${data.moduleTitle ? ` — ${data.moduleTitle}` : ''}`,
    `- **Personality Mode:** ${data.mode}`,
    `- **Exported:** ${exportedAt}`,
    '',
    '---',
    '',
    `## 1. Current Lesson Notes (${data.lessonNotesFilename || 'lesson.html'})`,
    '',
    '```html',
    data.lessonNotes || data.latestHtmlCode || '<!-- No lesson notes yet -->',
    '```',
    '',
    '---',
    '',
    '## 2. Chat History & Explanations',
    '',
  ].filter((x) => x !== undefined);

  for (const msg of data.messages) {
    const speaker = msg.role === 'assistant' ? 'CYBER AI (HTML5 Tutor)' : data.studentName || 'Student';
    const timeLabel = msg.timestamp ? ` (${new Date(msg.timestamp).toLocaleTimeString()})` : '';
    lines.push(`### ${speaker}${timeLabel}`);
    lines.push('');
    lines.push(stripInternalTags(msg.content));
    if (msg.code && msg.code.trim()) {
      lines.push('', '```html', msg.code.trim(), '```');
    }
    lines.push('');
  }

  if (data.quizHistory.length > 0) {
    lines.push('---', '', '## 3. Stored Quiz Results', '');
    data.quizHistory.forEach((attempt, idx) => {
      lines.push(
        `### Attempt ${idx + 1} — Lesson ${attempt.lessonStep} · Score: ${attempt.score}/${attempt.total}`
      );
      lines.push('');
      attempt.questions.forEach((q, qIdx) => {
        const chosen = attempt.selectedAnswers[qIdx];
        const chosenLabel = typeof chosen === 'number' && q.options[chosen] ? q.options[chosen] : 'N/A';
        const correctLabel = q.options[q.correctIndex] || '';
        const status = chosen === q.correctIndex ? 'Correct' : 'Incorrect';
        lines.push(`${qIdx + 1}. **${q.question}**`);
        lines.push(`   - Your Answer: ${chosenLabel} (${status})`);
        lines.push(`   - Correct Answer: ${correctLabel}`);
        lines.push(`   - Explanation: ${q.explanation}`);
      });
      lines.push('');
    });
  }

  return lines.join('\n');
}

export function downloadLessonMarkdown(data: ExportPayload): void {
  const md = buildLessonMarkdown(data);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const lvl = typeof data.currentLevel === 'number' ? data.currentLevel : data.currentStep;
  anchor.href = url;
  anchor.download = `trick-a4if-lesson-${lvl}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

// High-DPI A4 Canvas layout engine so Unicode (Bengali + English) renders crisply into a direct PDF file
const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN_X = 76;
const MARGIN_TOP = 76;
const MARGIN_BOTTOM = 84;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const BODY_FONT = `22px 'Hind Siliguri', 'Noto Sans Bengali', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`;
const BOLD_FONT = `700 22px 'Hind Siliguri', 'Noto Sans Bengali', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`;
const SECTION_FONT = `700 26px 'Hind Siliguri', 'Noto Sans Bengali', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`;
const META_FONT = `600 18px 'Hind Siliguri', 'Noto Sans Bengali', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`;
const CODE_FONT = `18px 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  ctx.font = font;
  const paragraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let currentLine = '';
    const tokens = para.split(/(\s+)/);
    for (const token of tokens) {
      const candidate = currentLine + token;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine.trimEnd()) {
          lines.push(currentLine.trimEnd());
          currentLine = token.trimStart();
        } else {
          // Single token wider than maxWidth: break by character
          let chunk = '';
          for (const ch of Array.from(token)) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        }
      }
    }
    if (currentLine) {
      lines.push(currentLine.trimEnd());
    }
  }
  return lines;
}

class PdfCanvasBuilder {
  private pages: HTMLCanvasElement[] = [];
  private ctx!: CanvasRenderingContext2D;
  private y = MARGIN_TOP;

  constructor() {
    this.addPage();
  }

  private addPage(): void {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.textBaseline = 'top';
    this.pages.push(canvas);
    this.ctx = ctx;
    this.y = MARGIN_TOP;
  }

  private ensureSpace(height: number): void {
    if (this.y + height > PAGE_H - MARGIN_BOTTOM) {
      this.addPage();
    }
  }

  get context(): CanvasRenderingContext2D {
    return this.ctx;
  }

  drawHeader(data: ExportPayload): void {
    const lvl = typeof data.currentLevel === 'number' ? data.currentLevel : data.currentStep;
    const exportedAt = new Date().toLocaleString();
    const title = 'TRICK A4IF CYBER TEAM — Lesson Notes & Chat History';
    const subParts = [
      data.studentName ? `Student: ${data.studentName}` : '',
      `Level ${lvl}${data.moduleTitle ? ` · ${data.moduleTitle}` : ''}`,
      `Mode: ${data.mode}`,
      exportedAt,
    ].filter(Boolean);

    const cardH = 128;
    this.ctx.fillStyle = '#0f172a';
    this.roundRect(MARGIN_X, this.y, CONTENT_W, cardH, 14, true, false);

    this.ctx.fillStyle = '#10b981';
    this.ctx.fillRect(MARGIN_X, this.y, 10, cardH);

    this.ctx.fillStyle = '#f8fafc';
    this.ctx.font = `700 28px 'Hind Siliguri', 'Noto Sans Bengali', 'Plus Jakarta Sans', system-ui, sans-serif`;
    this.ctx.fillText(title, MARGIN_X + 28, this.y + 24);

    this.ctx.fillStyle = '#94a3b8';
    this.ctx.font = META_FONT;
    const metaLines = wrapCanvasText(this.ctx, subParts.join('   |   '), CONTENT_W - 52, META_FONT);
    metaLines.slice(0, 2).forEach((line, idx) => {
      this.ctx.fillText(line, MARGIN_X + 28, this.y + 68 + idx * 24);
    });

    this.y += cardH + 28;
  }

  drawSectionTitle(title: string): void {
    this.ensureSpace(58);
    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = SECTION_FONT;
    this.ctx.fillText(title, MARGIN_X, this.y);
    this.y += 36;
    this.ctx.strokeStyle = '#cbd5e1';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.moveTo(MARGIN_X, this.y);
    this.ctx.lineTo(MARGIN_X + CONTENT_W, this.y);
    this.ctx.stroke();
    this.y += 18;
  }

  drawCodeBlock(label: string, code: string): void {
    const rawLines = wrapCanvasText(this.ctx, code || '<!-- Empty -->', CONTENT_W - 44, CODE_FONT);
    const lineH = 26;

    this.ensureSpace(74);
    this.ctx.fillStyle = '#0f766e';
    this.ctx.font = META_FONT;
    this.ctx.fillText(label, MARGIN_X, this.y);
    this.y += 28;

    let idx = 0;
    while (idx < rawLines.length) {
      const availH = PAGE_H - MARGIN_BOTTOM - this.y - 24;
      const maxFit = Math.max(1, Math.floor(availH / lineH));
      const chunk = rawLines.slice(idx, idx + maxFit);
      const boxH = chunk.length * lineH + 28;

      this.ctx.fillStyle = '#f8fafc';
      this.ctx.strokeStyle = '#cbd5e1';
      this.ctx.lineWidth = 1.5;
      this.roundRect(MARGIN_X, this.y, CONTENT_W, boxH, 10, true, true);

      this.ctx.fillStyle = '#0f172a';
      this.ctx.font = CODE_FONT;
      chunk.forEach((line, cIdx) => {
        this.ctx.fillText(line, MARGIN_X + 20, this.y + 14 + cIdx * lineH);
      });

      this.y += boxH + 16;
      idx += chunk.length;
      if (idx < rawLines.length) {
        this.addPage();
      }
    }
  }

  drawChatMessage(msg: ChatMessage, studentLabel: string, chosenQuizIdx?: number): void {
    const isUser = msg.role === 'user';
    const speaker = isUser ? studentLabel || 'Student' : 'CYBER AI · HTML5 Tutor';
    const timeStr = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString() : '';
    const cleaned = stripInternalTags(msg.content)
      .replace(/```(?:html|HTML5|htm)?\s*\n?([\s\S]*?)```/gi, '')
      .trim();

    const textLines = cleaned ? wrapCanvasText(this.ctx, cleaned, CONTENT_W - 44, BODY_FONT) : [];
    const lineH = 32;

    // Draw header + text box cleanly across page boundaries if long
    const headerH = 38;
    const minBlockH = headerH + Math.min(textLines.length, 3) * lineH + 24;
    this.ensureSpace(minBlockH);

    let linePos = 0;
    let firstChunk = true;

    do {
      const avail = PAGE_H - MARGIN_BOTTOM - this.y;
      const overhead = firstChunk ? 56 : 24;
      const maxFit = Math.max(1, Math.floor((avail - overhead) / lineH));
      const slice = textLines.slice(linePos, linePos + maxFit);
      const boxH = (firstChunk ? 42 : 16) + Math.max(slice.length, 1) * lineH + 16;

      this.ctx.fillStyle = isUser ? '#ecfdf5' : '#f8fafc';
      this.ctx.strokeStyle = isUser ? '#6ee7b7' : '#cbd5e1';
      this.ctx.lineWidth = 1.5;
      this.roundRect(MARGIN_X, this.y, CONTENT_W, boxH, 10, true, true);

      this.ctx.fillStyle = isUser ? '#059669' : '#0284c7';
      this.ctx.fillRect(MARGIN_X, this.y, 7, boxH);

      let cursorY = this.y + 12;
      if (firstChunk) {
        this.ctx.fillStyle = isUser ? '#065f46' : '#0f172a';
        this.ctx.font = META_FONT;
        this.ctx.fillText(timeStr ? `${speaker}  ·  ${timeStr}` : speaker, MARGIN_X + 20, cursorY);
        cursorY += 28;
      }

      this.ctx.fillStyle = '#1e293b';
      this.ctx.font = BODY_FONT;
      slice.forEach((line, i) => {
        this.ctx.fillText(line, MARGIN_X + 20, cursorY + i * lineH);
      });

      this.y += boxH + 12;
      linePos += slice.length;
      firstChunk = false;
      if (linePos < textLines.length) {
        this.addPage();
      }
    } while (linePos < textLines.length);

    if (msg.code && msg.code.trim()) {
      this.drawCodeBlock('Code Snippet', msg.code.trim());
    }

    if (msg.liveQuiz) {
      const qLines = wrapCanvasText(this.ctx, `Checkpoint Quiz: ${msg.liveQuiz.question}`, CONTENT_W - 44, BOLD_FONT);
      const rightOpt = msg.liveQuiz.options[msg.liveQuiz.correctIndex] || '';
      const statusText =
        typeof chosenQuizIdx === 'number'
          ? `Your Choice: ${msg.liveQuiz.options[chosenQuizIdx] || '—'} (${chosenQuizIdx === msg.liveQuiz.correctIndex ? 'Correct' : 'Incorrect'}) · Answer: ${rightOpt}`
          : `Answer: ${rightOpt}`;
      const ansLines = wrapCanvasText(this.ctx, statusText, CONTENT_W - 44, META_FONT);
      const quizH = qLines.length * 30 + ansLines.length * 26 + 28;
      this.ensureSpace(quizH);

      this.ctx.fillStyle = '#f0f9ff';
      this.ctx.strokeStyle = '#7dd3fc';
      this.ctx.lineWidth = 1.5;
      this.roundRect(MARGIN_X, this.y, CONTENT_W, quizH, 10, true, true);

      let qy = this.y + 14;
      this.ctx.fillStyle = '#0c4a6e';
      this.ctx.font = BOLD_FONT;
      qLines.forEach((l) => {
        this.ctx.fillText(l, MARGIN_X + 20, qy);
        qy += 30;
      });
      this.ctx.fillStyle = '#0369a1';
      this.ctx.font = META_FONT;
      ansLines.forEach((l) => {
        this.ctx.fillText(l, MARGIN_X + 20, qy);
        qy += 26;
      });
      this.y += quizH + 14;
    }
  }

  drawQuizAttempt(attempt: QuizAttempt, index: number): void {
    const head = `Attempt ${index + 1} · Lesson ${attempt.lessonStep} · Score: ${attempt.score}/${attempt.total}`;
    this.ensureSpace(64);
    this.ctx.fillStyle = '#0f172a';
    this.ctx.font = BOLD_FONT;
    this.ctx.fillText(head, MARGIN_X, this.y);
    this.y += 32;

    attempt.questions.forEach((q, qIdx) => {
      const chosen = attempt.selectedAnswers[qIdx];
      const chosenText = typeof chosen === 'number' && q.options[chosen] ? q.options[chosen] : 'N/A';
      const rightText = q.options[q.correctIndex] || '';
      const ok = chosen === q.correctIndex;
      const summary = `${qIdx + 1}. ${q.question}\nYour Answer: ${chosenText} (${ok ? 'Correct' : 'Incorrect'}) | Correct: ${rightText}${q.explanation ? `\nNote: ${q.explanation}` : ''}`;
      const lines = wrapCanvasText(this.ctx, summary, CONTENT_W - 32, META_FONT);
      const boxH = lines.length * 26 + 22;
      this.ensureSpace(boxH);

      this.ctx.fillStyle = '#f8fafc';
      this.ctx.strokeStyle = '#e2e8f0';
      this.ctx.lineWidth = 1.5;
      this.roundRect(MARGIN_X, this.y, CONTENT_W, boxH, 8, true, true);
      this.ctx.fillStyle = '#334155';
      this.ctx.font = META_FONT;
      lines.forEach((l, li) => {
        this.ctx.fillText(l, MARGIN_X + 16, this.y + 11 + li * 26);
      });
      this.y += boxH + 10;
    });
    this.y += 10;
  }

  private roundRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: boolean,
    stroke: boolean
  ): void {
    this.ctx.beginPath();
    this.ctx.roundRect(x, y, w, h, r);
    if (fill) this.ctx.fill();
    if (stroke) this.ctx.stroke();
  }

  toPdf(filename: string): void {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'a4',
      compress: true,
    });
    const pdfW = doc.internal.pageSize.getWidth();
    const pdfH = doc.internal.pageSize.getHeight();
    const totalPages = this.pages.length;

    this.pages.forEach((canvas, idx) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#64748b';
        ctx.font = `16px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textBaseline = 'bottom';
        ctx.fillText(
          `TRICK A4IF CYBER TEAM · HTML5 AI Studio`,
          MARGIN_X,
          PAGE_H - 30
        );
        const pageLabel = `Page ${idx + 1} / ${totalPages}`;
        const labelW = ctx.measureText(pageLabel).width;
        ctx.fillText(pageLabel, PAGE_W - MARGIN_X - labelW, PAGE_H - 30);
      }

      if (idx > 0) doc.addPage();
      const imgData = canvas.toDataURL('image/png');
      doc.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');
    });

    doc.save(filename);
  }
}

export function exportLessonPdf(data: ExportPayload): void {
  const lvl = typeof data.currentLevel === 'number' ? data.currentLevel : data.currentStep;
  const builder = new PdfCanvasBuilder();
  builder.drawHeader(data);

  // 1. Current Lesson Notes (Notepad + Code Lab)
  builder.drawSectionTitle('1. Current Lesson Notes');
  const notesText = (data.lessonNotes || '').trim();
  const labCode = (data.latestHtmlCode || '').trim();
  if (notesText) {
    builder.drawCodeBlock(
      `Lesson Notes (${data.lessonNotesFilename || 'lesson.html'})`,
      notesText
    );
  }
  if (labCode && labCode !== notesText) {
    builder.drawCodeBlock('Code Lab Snapshot (index.html)', labCode);
  }
  if (!notesText && !labCode) {
    builder.drawCodeBlock('Lesson Notes', '<!-- No notes saved yet -->');
  }

  // 2. Chat History & Explanations
  builder.drawSectionTitle(`2. Chat History & Explanations (${data.messages.length})`);
  const studentLabel = data.studentName || 'Student';
  for (const msg of data.messages) {
    builder.drawChatMessage(msg, studentLabel, data.inlineQuizAnswers?.[msg.id]);
  }

  // 3. Quiz Results
  if (data.quizHistory.length > 0) {
    builder.drawSectionTitle('3. Stored Quiz Results');
    data.quizHistory.forEach((attempt, idx) => {
      builder.drawQuizAttempt(attempt, idx);
    });
  }

  builder.toPdf(`trick-a4if-lesson-${lvl}-notes-chat.pdf`);
}
