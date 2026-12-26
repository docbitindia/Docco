import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";
import { getAppTheme, setAppTheme, subscribeAppTheme } from "@/lib/theme";

/** Light/dark switch shared by the start screen and the workspace header. */
export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore(subscribeAppTheme, getAppTheme, () => "light" as const);
  const nextTheme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setAppTheme(nextTheme)}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:size-11",
        className,
      )}
      aria-label={`Switch to ${nextTheme} theme`}
      title={`Switch to ${nextTheme} theme`}
    >
      {theme === "dark" ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
    </button>
  );
}

/** Tile-style theme picker for the mobile workspace header: shows the theme you would switch to, with a chevron. */
export function ThemeMenu() {
  const theme = useSyncExternalStore(subscribeAppTheme, getAppTheme, () => "light" as const);
  const NextIcon = theme === "dark" ? Sun : Moon;
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <button type="button" aria-label="Choose theme" title="Theme" className="mh-tile w-[3.6rem] px-1">
          <NextIcon className="size-[1.35rem]" aria-hidden="true" />
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} className="z-50 min-w-40 rounded-xl border border-border bg-popover p-1 shadow-panel">
          {([["light", "Light", Sun], ["dark", "Dark", Moon]] as const).map(([value, label, Icon]) => (
            <Menu.Item key={value} onSelect={() => setAppTheme(value)} className="flex h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm text-foreground outline-none data-[highlighted]:bg-muted">
              <Icon className="size-4" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              {theme === value ? <Check className="size-4 text-muted-foreground" aria-hidden="true" /> : null}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
