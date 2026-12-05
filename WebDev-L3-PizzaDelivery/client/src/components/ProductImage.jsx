import { useState } from 'react';
import { Pizza } from 'lucide-react';

const ProductImage = ({
  src,
  alt = 'Pizza',
  icon: Icon = Pizza,
  className = '',
  iconClassName = 'h-10 w-10',
  ...rest
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-cream text-primary/50 ${className}`}
      >
        <Icon className={iconClassName} strokeWidth={1.5} aria-hidden="true" />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      loading="lazy"
      className={`object-cover ${className}`}
      {...rest}
    />
  );
};

export default ProductImage;
