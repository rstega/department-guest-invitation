export default function Button({
  children,
  loading = false,
  disabled = false,
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  ...props
}) {
  const variantClasses = {
    primary: 'btn-primary',
    secondary: 'btn-neutral',
    ghost: 'btn-ghost',
    success: 'btn-success text-success-content',
    warning: 'btn-warning text-warning-content',
    error: 'btn-error text-error-content',
    outline: 'btn-outline',
  };

  const sizeClasses = {
    xs: 'btn-xs',
    sm: 'btn-sm',
    md: 'min-h-11',
    lg: 'btn-lg',
  };

  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? 'true' : undefined}
      className={`btn ${variantClasses[variant] || 'btn-primary'} ${sizeClasses[size] || ''} transition-colors duration-150 ${className}`}
      {...props}
    >
      {loading && <span className="loading loading-spinner loading-xs" aria-hidden="true" />}
      {children}
    </button>
  );
}
