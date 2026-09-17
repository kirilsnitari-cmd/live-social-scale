import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Button hierarchy (light-first):
 *   primary   → `live` / `default`: solid brand violet, one per screen
 *   gradient  → reserved for LIVE / create moments only (central "+", Go Live)
 *   secondary → `outline` / `glass`: white surface, hairline border
 *   tertiary  → `ghost` / `link`: text-only actions
 *   destructive → `destructive`, always visually quieter than primary
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-sm font-semibold cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.97] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-brand text-brand-foreground shadow-sm hover:brightness-110",
        live: "bg-brand text-brand-foreground shadow-sm hover:brightness-110",
        gradient: "bg-gradient-live text-live-foreground glow-live hover:brightness-105",
        social: "bg-social text-social-foreground shadow-sm hover:brightness-105",
        /* Community actions (join, request) carry the community violet. */
        community: "bg-violet text-violet-foreground shadow-sm hover:brightness-105",
        /* Places / venues speak mint. */
        mint: "bg-mint text-mint-foreground shadow-sm hover:brightness-105",

        glass: "bg-surface/90 text-foreground border border-border shadow-sm hover:bg-muted",
        destructive:
          "bg-destructive/10 text-destructive border border-destructive/25 hover:bg-destructive/15",
        outline: "border border-input bg-surface/90 hover:bg-muted",
        secondary: "bg-secondary text-secondary-foreground border border-border hover:bg-muted",
        ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
        link: "text-brand underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 rounded-xl px-3.5 text-xs font-medium",
        lg: "h-13 rounded-3xl px-8 text-base",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
