"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

/**
 * shadcn/ui Sonner toaster, adapted for Kindra (docs/adr/0005):
 *  - light only (the generated version followed the OS theme through next-themes; Kindra has no dark theme),
 *  - Raleway, not Sonner's built-in system font,
 *  - APC colours through the shadcn tokens in app/globals.css (popover = white, text = ink, border = line).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-ok-text" />,
        info: <InfoIcon className="size-4 text-brand" />,
        warning: <TriangleAlertIcon className="size-4 text-warn-text" />,
        error: <OctagonXIcon className="size-4 text-late-text" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          fontFamily: "var(--font-sans)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          title: "font-semibold",
          description: "text-charcoal!",
          actionButton: "bg-brand! text-white! font-semibold!",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
