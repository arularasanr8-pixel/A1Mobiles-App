/**
 * Color Sanitization Utility for html2canvas / PDF Exporting
 * Converts unsupported CSS color functions (like oklch and oklab from Tailwind CSS v4)
 * into universal HSL/HSLA equivalents that can be safely parsed by html2canvas.
 */

if (typeof window !== 'undefined' && typeof CanvasRenderingContext2D !== 'undefined') {
  try {
    const originalCreatePattern = CanvasRenderingContext2D.prototype.createPattern;
    CanvasRenderingContext2D.prototype.createPattern = function (image: any, repetition: string | null) {
      if (image) {
        const width = image.width || image.naturalWidth || image.videoWidth || 0;
        const height = image.height || image.naturalHeight || image.videoHeight || 0;
        if (width === 0 || height === 0) {
          console.warn('createPattern suppressed for 0-size image/canvas to prevent html2canvas crash.');
          const dummyCanvas = document.createElement('canvas');
          dummyCanvas.width = 1;
          dummyCanvas.height = 1;
          return originalCreatePattern.call(this, dummyCanvas, repetition || '');
        }
      }
      try {
        return originalCreatePattern.call(this, image, repetition || '');
      } catch (err) {
        console.warn('createPattern caught error, falling back to dummy pattern:', err);
        const dummyCanvas = document.createElement('canvas');
        dummyCanvas.width = 1;
        dummyCanvas.height = 1;
        return originalCreatePattern.call(this, dummyCanvas, repetition || '');
      }
    };
  } catch (patchErr) {
    console.error('Failed to patch CanvasRenderingContext2D.prototype.createPattern:', patchErr);
  }
}

export function convertOklchToHsl(str: string): string {
  if (!str) return '';
  return str.replace(/oklch\s*\(([^)]+)\)/gi, (match, innerContent) => {
    try {
      const cleanParts = innerContent.split('/').map(p => p.trim());
      const mainColorParts = cleanParts[0].split(/[\s,]+/).filter(Boolean);
      const alphaPart = cleanParts[1] ? cleanParts[1].trim() : null;

      if (mainColorParts.length < 3) return 'rgb(120, 120, 120)';

      const lVal = mainColorParts[0];
      const cVal = mainColorParts[1];
      const hVal = mainColorParts[2];

      let l = parseFloat(lVal);
      if (lVal.includes('%')) {
        // Keep as percentage scale
      } else if (l <= 1.0) {
        l = l * 100;
      }
      let c = parseFloat(cVal);
      if (cVal.includes('%')) {
        c = parseFloat(cVal) / 100;
      }
      const h = parseFloat(hVal);
      
      let s = Math.min(100, Math.max(0, (c / 0.4) * 100));
      if (c < 0.005) s = 0;

      if (alphaPart) {
        return `hsla(${h}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${alphaPart})`;
      } else {
        return `hsl(${h}, ${s.toFixed(1)}%, ${l.toFixed(1)}%)`;
      }
    } catch (err) {
      return 'rgb(120, 120, 120)';
    }
  });
}

export function convertOklabToHsl(str: string): string {
  if (!str) return '';
  return str.replace(/oklab\s*\(([^)]+)\)/gi, (match, innerContent) => {
    try {
      const cleanParts = innerContent.split('/').map(p => p.trim());
      const mainColorParts = cleanParts[0].split(/[\s,]+/).filter(Boolean);
      const alphaPart = cleanParts[1] ? cleanParts[1].trim() : null;

      if (mainColorParts.length < 3) return 'rgb(120, 120, 120)';

      const lVal = mainColorParts[0];
      const aVal = mainColorParts[1];
      const bVal = mainColorParts[2];

      let l = parseFloat(lVal);
      if (lVal.includes('%')) {
        l = l / 100;
      }
      let a = parseFloat(aVal);
      if (aVal.includes('%')) {
        a = parseFloat(aVal) / 100;
      }
      let b = parseFloat(bVal);
      if (bVal.includes('%')) {
        b = parseFloat(bVal) / 100;
      }
      
      const c = Math.sqrt(a * a + b * b);
      let h = Math.atan2(b, a) * (180 / Math.PI);
      if (h < 0) h += 360;
      
      let lPercent = l * 100;
      let sPercent = Math.min(100, Math.max(0, (c / 0.4) * 100));
      if (c < 0.005) sPercent = 0;
      
      if (alphaPart) {
        return `hsla(${h.toFixed(1)}, ${sPercent.toFixed(1)}%, ${lPercent.toFixed(1)}%, ${alphaPart})`;
      } else {
        return `hsl(${h.toFixed(1)}, ${sPercent.toFixed(1)}%, ${lPercent.toFixed(1)}%)`;
      }
    } catch (err) {
      return 'rgb(120, 120, 120)';
    }
  });
}

export function convertColors(str: string): string {
  if (!str) return '';
  let temp = str;
  if (temp.toLowerCase().includes('oklch')) {
    temp = convertOklchToHsl(temp);
  }
  if (temp.toLowerCase().includes('oklab')) {
    temp = convertOklabToHsl(temp);
  }
  return temp;
}

export function cleanOklch(clonedDoc: Document) {
  // 1. Process inline stylesheets (<style> tags)
  const styles = clonedDoc.querySelectorAll('style');
  styles.forEach((style) => {
    try {
      if (style.innerHTML && (style.innerHTML.toLowerCase().includes('oklch') || style.innerHTML.toLowerCase().includes('oklab'))) {
        style.innerHTML = convertColors(style.innerHTML);
      }
    } catch (e) {
      console.error('Error cleaning style tag:', e);
    }
  });

  // 2. Process all element style attributes
  const elementsWithStyles = clonedDoc.querySelectorAll('[style]');
  elementsWithStyles.forEach((el) => {
    try {
      const styleAttr = el.getAttribute('style');
      if (styleAttr && (styleAttr.toLowerCase().includes('oklch') || styleAttr.toLowerCase().includes('oklab'))) {
        el.setAttribute('style', convertColors(styleAttr));
      }
    } catch (e) {
      console.error('Error cleaning element inline styles:', e);
    }
  });

  // 3. Process system-wide CSS rules
  try {
    const styleSheets = Array.from(clonedDoc.styleSheets);
    styleSheets.forEach((sheet) => {
      try {
        const rules = Array.from(sheet.cssRules || sheet.rules || []);
        let cleanedRulesText = '';
        let hasUnsupportedColor = false;
        
        rules.forEach((rule) => {
          let ruleText = rule.cssText;
          if (ruleText.toLowerCase().includes('oklch') || ruleText.toLowerCase().includes('oklab')) {
            hasUnsupportedColor = true;
            ruleText = convertColors(ruleText);
          }
          cleanedRulesText += ruleText + '\n';
        });

        if (hasUnsupportedColor) {
          const newStyle = clonedDoc.createElement('style');
          newStyle.innerHTML = cleanedRulesText;
          clonedDoc.head.appendChild(newStyle);
          
          if (sheet.ownerNode && sheet.ownerNode.parentNode) {
            sheet.ownerNode.parentNode.removeChild(sheet.ownerNode);
          }
        }
      } catch (sheetErr) {
        console.warn('Could not sanitize stylesheet rules directly. Removing stylesheet node to prevent crash:', sheetErr);
        try {
          if (sheet.ownerNode && sheet.ownerNode.parentNode) {
            sheet.ownerNode.parentNode.removeChild(sheet.ownerNode);
          }
        } catch (removeErr) {
          console.error('Failed to remove unreadable stylesheet node:', removeErr);
        }
      }
    });
  } catch (err) {
    console.error('Error in style sheet cleanOklch traversal:', err);
  }
}

/**
 * Intercepts the window's getComputedStyle globally.
 * Returns a CSSStyleDeclaration proxy that returns standard CSS color coordinates (HSL/RGB)
 * whenever a library (like html2canvas) requests the computed colors of elements.
 */
export function patchGetComputedStyle(win: Window) {
  if (!win || (win as any).__getComputedStylePatched) return;
  
  // Patch navigator.share to prevent concurrent / duplicate sharing triggers which crash with "An earlier share has not yet completed"
  if (win.navigator && win.navigator.share) {
    try {
      const originalShare = win.navigator.share;
      let isSharingInProgress = false;
      win.navigator.share = async function (data) {
        if (isSharingInProgress) {
          console.warn('An earlier share is currently active. Suppressing duplicate share request.');
          return;
        }
        isSharingInProgress = true;
        try {
          return await originalShare.call(win.navigator, data);
        } finally {
          setTimeout(() => {
            isSharingInProgress = false;
          }, 1000);
        }
      };
    } catch (e) {
      console.warn('Failed to patch navigator.share:', e);
    }
  }

  const originalGetComputedStyle = win.getComputedStyle;
  win.getComputedStyle = function (elt: Element, pseudoElt?: string) {
    let style;
    try {
      style = originalGetComputedStyle.call(win, elt, pseudoElt);
    } catch (e) {
      try {
        style = originalGetComputedStyle(elt, pseudoElt);
      } catch (e2) {
        try {
          style = window.getComputedStyle(elt, pseudoElt);
        } catch (e3) {
          return null as any;
        }
      }
    }
    if (!style) return style;

    return new Proxy(style, {
      get(target, prop, receiver) {
        if (prop === 'getPropertyValue') {
          return function (propertyName: string) {
            const val = target.getPropertyValue(propertyName);
            if (typeof val === 'string' && (val.toLowerCase().includes('oklch') || val.toLowerCase().includes('oklab'))) {
              return convertColors(val);
            }
            return val;
          };
        }
        
        // Retrieve property value from target directly rather than passing the proxy receiver.
        // Passing the receiver to native DOM property getters throws an "Illegal invocation" TypeError.
        let val;
        try {
          val = (target as any)[prop];
        } catch (e) {
          val = Reflect.get(target, prop);
        }

        if (typeof val === 'string' && (val.toLowerCase().includes('oklch') || val.toLowerCase().includes('oklab'))) {
          return convertColors(val);
        }
        
        if (typeof val === 'function') {
          return val.bind(target);
        }
        
        return val;
      }
    });
  };
  (win as any).__getComputedStylePatched = true;
}
