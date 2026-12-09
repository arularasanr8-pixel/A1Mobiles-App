import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface ServiceBarcodeProps {
  serviceId: string;
  width?: number;
  height?: number;
  displayValue?: boolean;
  fontSize?: number;
  className?: string;
  vertical?: boolean;
  textColor?: string;
  lineColor?: string;
  background?: string;
  showBorder?: boolean;
  style?: React.CSSProperties;
  rectWidth?: number | string;
  rectHeight?: number | string;
}

/**
 * Genuine CODE_128 standard barcode generator.
 * Encodes the exact Service ID directly from Firestore (e.g., service.serviceId).
 * 100% Programmatic SVG code — Exact style matching Untitled-1.png
 */
export const ServiceBarcode: React.FC<ServiceBarcodeProps> = React.memo(({
  serviceId,
  width = 1.4,
  height = 42,
  displayValue = true,
  fontSize = 16,
  className = '',
  vertical = false,
  textColor = '#000000',
  lineColor = '#000000',
  background = '#FFFFFF',
  showBorder = false,
  style,
  rectWidth,
  rectHeight,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cleanId = String(serviceId || '').trim().toUpperCase() || 'SRV260901';

  useEffect(() => {
    if (svgRef.current && cleanId) {
      try {
        while (svgRef.current.firstChild) {
          svgRef.current.removeChild(svgRef.current.firstChild);
        }

        JsBarcode(svgRef.current, cleanId, {
          format: 'CODE128',
          width: width,
          height: height,
          displayValue: displayValue,
          font: "'Chuck Noon', 'Manrope', sans-serif",
          fontOptions: 'bold',
          fontSize: fontSize,
          textMargin: -2,
          textAlign: 'center',
          textPosition: 'bottom',
          lineColor: lineColor,
          background: background,
          margin: 4,
        });

        if (rectWidth || rectHeight) {
          const firstRect = svgRef.current.querySelector('rect');
          if (firstRect) {
            if (rectWidth) {
              const rw = typeof rectWidth === 'number' ? `${rectWidth}px` : rectWidth;
              firstRect.style.width = rw;
              firstRect.setAttribute('width', String(rectWidth).replace('px', ''));
            }
            if (rectHeight) {
              const rh = typeof rectHeight === 'number' ? `${rectHeight}px` : rectHeight;
              firstRect.style.height = rh;
              firstRect.setAttribute('height', String(rectHeight).replace('px', ''));
            }
          }
        }
      } catch (err) {
        console.error('JsBarcode render error for:', cleanId, err);
      }
    }
  }, [cleanId, width, height, displayValue, fontSize, lineColor, background, rectWidth, rectHeight]);

  if (vertical) {
    return (
      <div 
        style={style}
        className={`inline-flex items-center justify-center bg-white ${showBorder ? 'border border-slate-200 rounded-lg p-1' : ''} ${className}`}
      >
        <div className="transform -rotate-90 origin-center flex items-center justify-center">
          <svg ref={svgRef} className="block overflow-visible" />
        </div>
      </div>
    );
  }

  return (
    <div 
      style={style}
      className={`inline-flex items-center justify-center bg-white ${showBorder ? 'border border-slate-200 rounded-xl p-2 shadow-xs' : ''} ${className}`}
    >
      <svg ref={svgRef} className="block max-w-full overflow-visible" />
    </div>
  );
});

const verticalBarcodeCache = new Map<string, string>();

/**
 * Vertical Ticket Strip Barcode:
 * - Real scannable Code 128 barcode
 * - Full guard bars and crisp data bars
 * - Bold high-contrast uppercase Service ID text (e.g. SRV261075) rendered alongside barcode
 * - Pure white background and solid black bars/text
 * - Rotated -90° to fit seamlessly and completely inside the ticket strip
 */
export const VerticalTicketBarcode: React.FC<{ serviceId: string; className?: string }> = React.memo(({
  serviceId,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cleanId = String(serviceId || '').trim().toUpperCase() || 'SRV261001';

  useEffect(() => {
    if (!svgRef.current || !cleanId) return;

    try {
      while (svgRef.current.firstChild) {
        svgRef.current.removeChild(svgRef.current.firstChild);
      }

      // Code 128 modules: 11 start + (cleanId.length * 11) + 11 check + 13 stop = 35 + length * 11
      const numModules = 35 + cleanId.length * 11;
      const barWidth = Math.min(0.74, Math.max(0.55, 96 / numModules));

      JsBarcode(svgRef.current, cleanId, {
        format: 'CODE128',
        width: barWidth,
        height: 17,
        displayValue: true,
        font: "'Chuck Noon', 'Manrope', sans-serif",
        fontOptions: 'bold',
        fontSize: 9.5,
        textMargin: 2,
        lineColor: '#000000',
        background: '#FFFFFF',
        margin: 2,
      });
    } catch (err) {
      console.error('JsBarcode render error in VerticalTicketBarcode:', cleanId, err);
    }
  }, [cleanId]);

  return (
    <div
      style={{ height: '118px' }}
      className={`w-full bg-white flex items-center justify-center overflow-hidden select-none relative ${className}`}
      title={`Ticket ID: ${cleanId}`}
    >
      {/* Vertically oriented serial barcode and ID matching physical lottery ticket stub */}
      <div
        className="flex items-center justify-center shrink-0"
        style={{
          transform: 'rotate(-90deg)',
          transformOrigin: 'center center',
        }}
      >
        <svg ref={svgRef} className="block overflow-visible" />
      </div>
    </div>
  );
});

export default ServiceBarcode;
