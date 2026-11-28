import React from 'react';

/**
 * Plain static wrapper — content renders immediately, no scroll-triggered
 * animation. Kept as a component (rather than deleting every usage) so call
 * sites don't need to change; it just no longer does anything animated.
 */
const Reveal = ({ children, as: Tag = 'div', style, className = '', ...rest }) => (
  <Tag className={className} style={style} {...rest}>
    {children}
  </Tag>
);

export default Reveal;
