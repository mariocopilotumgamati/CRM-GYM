import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Variantes: `default` (lima, la acción principal; una por vista), `dark` (verde bosque), `outline`/`secondary`
 * (secundaria), `ghost` y `danger`. Tamaños: `sm`, `default`/`md`, `lg`, `icon`.
 */
export const buttonVariants = cva("button", {
  variants: {
    variant: {
      default: "button-primary",
      primary: "button-primary",
      dark: "button-dark",
      outline: "button-outline",
      secondary: "button-outline",
      ghost: "button-ghost",
      danger: "button-danger",
    },
    size: { default: "button-default", md: "button-md", sm: "button-sm", lg: "button-lg", icon: "button-icon" },
  },
  defaultVariants: { variant: "default", size: "default" },
});

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Bloquea el botón, conserva su ancho y muestra un indicador mientras se guarda. */
    isLoading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  isLoading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, className }));
  if (asChild)
    return (
      <Slot data-slot="button" className={classes} {...props}>
        {children}
      </Slot>
    );
  return (
    <button
      data-slot="button"
      className={classes}
      disabled={disabled}
      aria-busy={isLoading || undefined}
      {...props}
      {...(isLoading ? { "aria-disabled": true, onClick: undefined } : {})}
    >
      {isLoading ? (
        <>
          <span className="button-spinner" aria-hidden="true" />
          <span className="button-label">{children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
