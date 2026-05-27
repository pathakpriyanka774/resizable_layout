// resizable-layout-panel.js
class ResizableLayoutPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    // state
    this._dragging = null; // { divider, prev, next, startPos, prevSize, nextSize }
    this._minSize = 50; // px
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onMouseUp   = this._onMouseUp.bind(this);
  }

  static get observedAttributes() {
    return ['direction', 'numberofresizablepanels'];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue !== newValue) this.render();
  }

  connectedCallback() {
    this.render();
    // ensure cleanup on detach
    this._removeListeners = () => {
      window.removeEventListener('mousemove', this._onMouseMove);
      window.removeEventListener('mouseup', this._onMouseUp);
    };
  }

  disconnectedCallback() {
    this._removeListeners && this._removeListeners();
  }

  get direction() {
    return (this.getAttribute('direction') || 'horizontal').toLowerCase();
  }

  get panelCount() {
    const n = parseInt(this.getAttribute('numberofresizablepanels'));
    if (isNaN(n) || n < 2) return 2;
    if (n > 5) return 5;
    return n;
  }

  render() {
    // build base HTML + styles
    const dir = this.direction === 'vertical' ? 'column' : 'row';
    const isVertical = dir === 'column';
    const dividerCursor = isVertical ? 'row-resize' : 'col-resize';
    const dividerSizeStyle = isVertical ? 'height: 8px; width: 100%;' : 'width: 8px; height: 100%;';

    this.shadowRoot.innerHTML = `
      <style>
        :host { display:block; width:100%; height:100%; border:1px solid transparent; box-sizing: border-box; }
        .container {
          display:flex;
          flex-direction:${dir};
          width:100%;
          height:100%;
          overflow:hidden;
          user-select: none;
        }
        .panel {
          flex: 1 1 0%;
          min-width: ${this._minSize}px;
          min-height: ${this._minSize}px;
          box-sizing: border-box;
          padding: 8px;
          background: var(--panel-bg, #f3f3f3);
          border: 1px solid rgba(0,0,0,0.04);
          display:flex;
          align-items:center;
          justify-content:center;
        }
        .divider {
          background: var(--divider-bg, #ddd);
          ${dividerSizeStyle}
          flex: 0 0 auto;
          display:flex;
          align-items:center;
          justify-content:center;
          cursor: ${dividerCursor};
        }
        .divider:hover { background: var(--divider-hover, #bbb); }
        .divider .handle {
          width: ${isVertical ? '40px' : '2px'};
          height: ${isVertical ? '2px' : '40px'};
          opacity: 0.0;
        }
        .dragging {
          /* prevent selection while dragging */
          pointer-events: none;
        }
      </style>
      <div class="container" part="container"></div>
    `;

    this._buildPanels(this.panelCount, isVertical);
  }

  _buildPanels(n, isVertical) {
    const container = this.shadowRoot.querySelector('.container');
    container.innerHTML = ''; // reset

    // create panels and dividers
    for (let i = 0; i < n; i++) {
      const panel = document.createElement('div');
      panel.className = 'panel';
      panel.setAttribute('data-index', i.toString());
      // default content - user can populate via light DOM later if needed
      panel.innerHTML = `<slot name="panel-${i}">Panel ${i+1}</slot>`;
      container.appendChild(panel);

      if (i < n - 1) {
        const divider = document.createElement('div');
        divider.className = 'divider';
        divider.setAttribute('data-divider-index', i.toString());
        // tiny handle so cursor shows and it's easier to hit
        const handle = document.createElement('div');
        handle.className = 'handle';
        divider.appendChild(handle);

        // mousedown starts drag
        divider.addEventListener('mousedown', (e) => this._onMouseDown(e, divider, isVertical));
        
        container.appendChild(divider);
      }
    }
  }

  _onMouseDown(e, divider, isVertical) {
    e.preventDefault();
    this._normalizePanelSizes(isVertical);
    // find prev and next panels
    const idx = Number(divider.getAttribute('data-divider-index'));
    const panels = Array.from(this.shadowRoot.querySelectorAll('.panel'));
    const prev = panels[idx];
    const next = panels[idx + 1];

    // compute start info
    const rectPrev = prev.getBoundingClientRect();
    const rectNext = next.getBoundingClientRect();
    const startPos = isVertical ? e.clientY : e.clientX;

    // prefer measuring sizes in pixels (width or height)
    const prevSize = isVertical ? rectPrev.height : rectPrev.width;
    const nextSize = isVertical ? rectNext.height : rectNext.width;

    // store dragging state
    this._dragging = { divider, prev, next, startPos, prevSize, nextSize, isVertical };

    // attach listeners to window
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);

    // optional: add dragging class to avoid text selection
    this.shadowRoot.querySelector('.container').classList.add('dragging');
  }

  _normalizePanelSizes(isVertical) {
    const panels = Array.from(this.shadowRoot.querySelectorAll('.panel'));
    for (const panel of panels) {
      const rect = panel.getBoundingClientRect();
      const size = isVertical ? rect.height : rect.width;
      panel.style.flex = `0 0 ${size}px`;
      panel.style.flexBasis = `${size}px`;
    }
  }

  _onMouseMove(e) {
    if (!this._dragging) return;
    e.preventDefault();

    const { isVertical, startPos, prevSize, nextSize, prev, next } = this._dragging;
    const curPos = isVertical ? e.clientY : e.clientX;
    const delta = curPos - startPos;

    // desired new sizes in px
    let newPrev = prevSize + delta;
    let newNext = nextSize - delta;

    const min = this._minSize;

    // clamp min sizes
    if (newPrev < min) {
      newPrev = min;
      newNext = prevSize + nextSize - min;
    } else if (newNext < min) {
      newNext = min;
      newPrev = prevSize + nextSize - min;
    }

    // convert to flex-basis in px by setting style directly
    prev.style.flexBasis = `${newPrev}px`;
    next.style.flexBasis = `${newNext}px`;

  }

  _onMouseUp(e) {
    if (!this._dragging) return;
    this._dragging = null;
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    this.shadowRoot.querySelector('.container').classList.remove('dragging');
  }
}

customElements.define('resizable-layout-panel', ResizableLayoutPanel);
