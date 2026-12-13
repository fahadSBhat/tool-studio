import type { SVGProps } from 'react';

/** Custom SVG icon example. Add one file per custom icon under src/icons/ and export it from index.ts. */
export const VerifiedIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg
    viewBox="0 0 24 24"
    width="1em"
    height="1em"
    fill="currentColor"
    aria-hidden="true"
    {...props}
  >
    <path d="M12 2l2.4 1.7 2.9-.2 1.2 2.7 2.5 1.5-.5 2.9L21 13l-1.5 2.5-.2 2.9-2.9.2L14.4 20 12 22l-2.4-2-2.9-.2-.2-2.9L5 13l.5-2.4-.5-2.9 2.5-1.5 1.2-2.7 2.9.2L12 2zm-1.2 13.2l5-5-1.4-1.4-3.6 3.6-1.6-1.6-1.4 1.4 3 3z" />
  </svg>
);
