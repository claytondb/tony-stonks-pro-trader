/**
 * Dialogue Box
 * Shows story dialogue with typewriter effect
 */

export interface DialogueCallbacks {
  onComplete?: () => void;
  onSkip?: () => void;
}

export class DialogueBox {
  private container: HTMLElement;
  private dialogueElement: HTMLElement | null = null;
  private textElement: HTMLElement | null = null;
  private currentLines: string[] = [];
  private currentIndex = 0;
  private isTyping = false;
  private typeTimeout: number | null = null;
  private callbacks: DialogueCallbacks;
  
  constructor(container: HTMLElement, callbacks: DialogueCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.createElements();
  }
  
  private createElements(): void {
    const style = document.createElement('style');
    style.textContent = `
      .dialogue-box { --u:clamp(9px,1.48vh,22px); position:absolute; left:50%; bottom:calc(var(--u)*4); transform:translateX(-50%); display:none; pointer-events:auto; cursor:pointer; z-index:100; box-sizing:border-box; width:min(86vw, calc(var(--u)*62)); padding:calc(var(--u)*1.1) calc(var(--u)*1.8) calc(var(--u)*1.2); background:rgba(8,13,22,.92); border-left:calc(var(--u)*.45) solid #3BE38B; color:#fff; font-family:'Kanit',sans-serif; box-shadow:0 calc(var(--u)*.8) calc(var(--u)*2) rgba(0,0,0,.4); }
      .dialogue-box.visible { display:block; animation:dialogueIn .18s ease-out; }
      @keyframes dialogueIn { from { opacity:0; transform:translateX(-50%) translateY(calc(var(--u)*1.2)); } }
      .dialogue-speaker { font-weight:800; font-size:calc(var(--u)*1.35); letter-spacing:.12em; text-transform:uppercase; color:#FFC01E; }
      .dialogue-text { font-weight:500; font-size:calc(var(--u)*2); line-height:1.35; min-height:2.7em; padding-right:calc(var(--u)*11); }
      .dialogue-continue { position:absolute; right:calc(var(--u)*1.6); bottom:calc(var(--u)*1.1); font-size:calc(var(--u)*1.3); color:rgba(255,255,255,.85); }
      .dialogue-continue kbd { font:700 calc(var(--u)*1.15)/1 'Kanit',sans-serif; color:#10151d; background:#fff; border-radius:calc(var(--u)*.3); padding:calc(var(--u)*.3) calc(var(--u)*.6); margin-right:calc(var(--u)*.5); }
      @media (prefers-reduced-motion: reduce) { .dialogue-box.visible { animation:none; } }
    `;
    document.head.appendChild(style);
    
    const box = document.createElement('div');
    box.className = 'dialogue-box';
    box.innerHTML = `
      <div class="dialogue-speaker"></div>
      <div class="dialogue-text"></div>
      <div class="dialogue-continue"><kbd>Space</kbd>Next</div>
    `;
    
    this.container.appendChild(box);
    this.dialogueElement = box;
    this.textElement = box.querySelector('.dialogue-text');
    
    // Handle input
    window.addEventListener('keydown', this.handleInput.bind(this));
    box.addEventListener('click', () => this.advance());
  }
  
  private handleInput(e: KeyboardEvent): void {
    if (!this.dialogueElement?.classList.contains('visible')) return;
    
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      this.advance();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      this.skip();
    }
  }
  
  /**
   * Show dialogue sequence
   */
  show(lines: string[]): void {
    if (lines.length === 0) {
      this.callbacks.onComplete?.();
      return;
    }
    
    this.currentLines = lines;
    this.currentIndex = 0;
    this.dialogueElement?.classList.add('visible');
    this.showLine(this.currentLines[0]);
  }
  
  /**
   * Hide dialogue
   */
  hide(): void {
    this.dialogueElement?.classList.remove('visible');
    if (this.typeTimeout) {
      clearTimeout(this.typeTimeout);
      this.typeTimeout = null;
    }
    this.isTyping = false;
  }
  
  /**
   * Show a single line with typewriter effect
   */
  private showLine(line: string): void {
    if (!this.textElement) return;
    
    // Parse speaker from line (format: "SPEAKER: text")
    const speakerMatch = line.match(/^([A-Z]+(?:\s+[A-Z]+)?):?\s*/);
    const speakerElement = this.dialogueElement?.querySelector('.dialogue-speaker') as HTMLElement;
    
    if (speakerMatch) {
      const speaker = speakerMatch[1];
      const text = line.slice(speakerMatch[0].length);
      
      if (speakerElement) {
        speakerElement.textContent = speaker;
        speakerElement.style.display = 'block';
      }
      
      this.typeText(text);
    } else {
      if (speakerElement) {
        speakerElement.style.display = 'none';
      }
      this.typeText(line);
    }
  }
  
  /**
   * Typewriter effect
   */
  private typeText(text: string): void {
    if (!this.textElement) return;
    
    this.isTyping = true;
    this.textElement.textContent = '';
    
    let charIndex = 0;
    const typeChar = () => {
      if (charIndex < text.length) {
        this.textElement!.textContent += text[charIndex];
        charIndex++;
        this.typeTimeout = window.setTimeout(typeChar, 30);
      } else {
        this.isTyping = false;
      }
    };
    
    typeChar();
  }
  
  /**
   * Advance to next line or complete typing
   */
  private advance(): void {
    // If still typing, complete immediately
    if (this.isTyping) {
      if (this.typeTimeout) {
        clearTimeout(this.typeTimeout);
        this.typeTimeout = null;
      }
      
      // Parse and show full text
      const line = this.currentLines[this.currentIndex];
      const speakerMatch = line.match(/^([A-Z]+(?:\s+[A-Z]+)?):?\s*/);
      const text = speakerMatch ? line.slice(speakerMatch[0].length) : line;
      
      if (this.textElement) {
        this.textElement.textContent = text;
      }
      this.isTyping = false;
      return;
    }
    
    // Move to next line
    this.currentIndex++;
    
    if (this.currentIndex >= this.currentLines.length) {
      // All lines shown
      this.hide();
      this.callbacks.onComplete?.();
    } else {
      this.showLine(this.currentLines[this.currentIndex]);
    }
  }
  
  /**
   * Skip all dialogue
   */
  private skip(): void {
    this.hide();
    this.callbacks.onSkip?.();
  }
}
