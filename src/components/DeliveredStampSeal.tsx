import React from 'react';
import { motion } from 'motion/react';

interface DeliveredStampSealProps {
  className?: string;
  size?: number;
}

const DELIVERED_LABEL = 'DELIVERED';

/**
 * 100% Programmatic SVG & CSS Rubber Stamp Component.
 * - NO AI images, NO bitmap files, NO OCR.
 * - Real selectable SVG <text>{DELIVERED_LABEL}</text> element.
 * - Dynamic appearance based strictly on Firestore status ("Delivered").
 * - Green circular double-ring stamp with 3 top stars, 3 bottom stars, and central banner.
 */
export const DeliveredStampSeal: React.FC<DeliveredStampSealProps> = ({
  className = '',
  size = 98,
}) => {
  return (
    <motion.div
      initial={{ scale: 1.25, opacity: 0, rotate: -18 }}
      animate={{ scale: 1, opacity: 0.95, rotate: -12 }}
      exit={{ scale: 0.85, opacity: 0 }}
      transition={{
        duration: 0.28,
        ease: [0.175, 0.885, 0.32, 1.2],
      }}
      style={{
        width: `${size}px`,
        height: `${size}px`,
      }}
      className={`pointer-events-none select-none drop-shadow-[0_2px_4px_rgba(5,138,71,0.25)] ${className}`}
    >
      <svg
        viewBox="0 0 200 200"
        className="w-full h-full"
        style={{ overflow: 'visible' }}
      >
        <defs>
          {/* Subtle ink grunge roughness for realistic physical rubber stamp look */}
          <filter id="stamp-ink-texture" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="3" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>

        <g filter="url(#stamp-ink-texture)">
          {/* Outer Distressed Circular Ring */}
          <circle
            cx="100"
            cy="100"
            r="86"
            fill="none"
            stroke="#058A47"
            strokeWidth="4.5"
            strokeDasharray="20 2 28 3 16 2 24 2"
          />

          {/* Inner Thin Circular Ring */}
          <circle
            cx="100"
            cy="100"
            r="76"
            fill="none"
            stroke="#058A47"
            strokeWidth="2"
          />

          {/* TOP 3 STARS (Arched along top) */}
          <g fill="#058A47" stroke="none">
            {/* Center Top Star */}
            <polygon
              points="100,32 103,41 112,41 105,46 107.5,55 100,50 92.5,55 95,46 88,41 97,41"
            />
            {/* Left Top Star */}
            <polygon
              transform="translate(-23, 5) rotate(-15 77 48)"
              points="77,36 79.5,43 87,43 81,47 83,54 77,50 71,54 73,47 67,43 74.5,43"
            />
            {/* Right Top Star */}
            <polygon
              transform="translate(23, 5) rotate(15 123 48)"
              points="123,36 125.5,43 133,43 127,47 129,54 123,50 117,54 119,47 113,43 120.5,43"
            />
          </g>

          {/* BOTTOM 3 STARS (Arched along bottom) */}
          <g fill="#058A47" stroke="none">
            {/* Center Bottom Star */}
            <polygon
              points="100,145 103,154 112,154 105,159 107.5,168 100,163 92.5,168 95,159 88,154 97,154"
            />
            {/* Left Bottom Star */}
            <polygon
              transform="translate(-23, -5) rotate(15 77 152)"
              points="77,146 79.5,153 87,153 81,157 83,164 77,160 71,164 73,157 67,153 74.5,153"
            />
            {/* Right Bottom Star */}
            <polygon
              transform="translate(23, -5) rotate(-15 123 152)"
              points="123,146 125.5,153 133,153 127,157 129,164 123,160 117,164 119,157 113,153 120.5,153"
            />
          </g>

          {/* CENTRAL RECTANGULAR BANNER */}
          <rect
            x="10"
            y="74"
            width="180"
            height="52"
            rx="4"
            fill="#FFFFFF"
            fillOpacity="0.94"
            stroke="#058A47"
            strokeWidth="3.8"
          />

          {/* Inner banner boundary line */}
          <rect
            x="14"
            y="78"
            width="172"
            height="44"
            rx="2.5"
            fill="none"
            stroke="#058A47"
            strokeWidth="1.2"
            strokeDasharray="14 1 18 2"
          />

          {/* "DELIVERED" BOLD RUBBER STAMP TEXT - REAL PROGRAMMATIC TEXT */}
          <text
            x="100"
            y="110"
            textAnchor="middle"
            fontFamily="Stencilio, Impact, 'Arial Black', -apple-system, sans-serif"
            fontSize="28.5"
            fontWeight="900"
            letterSpacing="2.2"
            fill="#058A47"
            stroke="none"
            style={{ textTransform: 'uppercase' }}
          >
            {DELIVERED_LABEL}
          </text>
        </g>
      </svg>
    </motion.div>
  );
};

export default DeliveredStampSeal;
