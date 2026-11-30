import type { ReactNode } from 'react';

interface TagProps {
  children: ReactNode;
  variant?: 'default' | 'primary' | 'teal';
  /** Extra classes for page-specific styling (e.g. emphasis on one tag). */
  className?: string;
}

export default function Tag({ children, variant = 'default', className = '' }: TagProps) {
  const classes = `tag${variant === 'primary' ? ' tag-primary' : ''}${variant === 'teal' ? ' tag-teal' : ''}${className ? ` ${className}` : ''}`;
  return <span className={classes}>{children}</span>;
}

