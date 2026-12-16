import React from 'react';
import { cn } from '../../lib/utils';

type SurfaceElement = 'div' | 'section' | 'form' | 'aside' | 'article';

export type SurfaceProps = React.HTMLAttributes<HTMLElement> &
  React.FormHTMLAttributes<HTMLFormElement> & {
    as?: SurfaceElement;
  };

export const SurfacePrimary: React.FC<SurfaceProps> = ({
  as = 'div',
  className,
  ...props
}) => {
  const Tag = as;
  return <Tag className={cn('rg-surface-primary rounded-2xl', className)} {...props} />;
};

export const SurfaceSecondary: React.FC<SurfaceProps> = ({
  as = 'div',
  className,
  ...props
}) => {
  const Tag = as;
  return <Tag className={cn('rg-surface-secondary rounded-2xl', className)} {...props} />;
};

export const SurfaceFlat: React.FC<SurfaceProps> = ({
  as = 'div',
  className,
  ...props
}) => {
  const Tag = as;
  return <Tag className={cn('rg-surface-flat rounded-xl', className)} {...props} />;
};
