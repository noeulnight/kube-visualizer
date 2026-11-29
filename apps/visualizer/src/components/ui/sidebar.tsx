import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { PanelLeft, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { ScrollArea } from "./scroll-area";
import { SidebarContext, useSidebar } from "./sidebar-context";

export function SidebarProvider({
  defaultOpen = true,
  children,
  className,
}: {
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [openMobile, setOpenMobile] = useState(false);

  const toggleSidebar = useCallback(() => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      setOpenMobile((prev) => !prev);
    } else {
      setOpen((prev) => !prev);
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === "b" &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault();
        toggleSidebar();
      } else if (event.key === "Escape" && openMobile) {
        setOpenMobile(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openMobile, toggleSidebar]);

  const value = useMemo(
    () => ({ open, setOpen, openMobile, setOpenMobile, toggleSidebar }),
    [open, openMobile, toggleSidebar],
  );

  return (
    <SidebarContext.Provider value={value}>
      <div
        className={cn(
          "flex h-[100dvh] w-full overflow-hidden bg-sidebar text-sidebar-foreground",
          className,
        )}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export function Sidebar({
  variant = "inset",
  className,
  children,
}: {
  variant?: "sidebar" | "inset";
  className?: string;
  children: ReactNode;
}) {
  const context = useSidebar();
  const isInset = variant === "inset";

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        data-state={context.open ? "expanded" : "collapsed"}
        data-variant={variant}
        className={cn(
          "hidden md:flex shrink-0 flex-col overflow-hidden bg-sidebar transition-[width,opacity] duration-200 ease-out",
          context.open ? "w-72 opacity-100" : "w-0 opacity-0",
          className,
        )}
      >
        <div
          className={cn(
            "flex h-full w-72 flex-col overflow-hidden",
            isInset && "py-2 pl-2 pr-0",
          )}
        >
          {children}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {context.openMobile && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => context.setOpenMobile(false)}
          />
          <aside className="relative z-10 flex h-full w-[min(20rem,88vw)] flex-col border-r border-border bg-sidebar pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-lg">
            {children}
          </aside>
        </div>
      )}
    </>
  );
}

export function SidebarInset({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <main
      className={cn(
        "relative flex flex-1 min-w-0 flex-col overflow-hidden bg-background md:m-2 md:rounded-xl md:shadow-sm",
        className,
      )}
    >
      {children}
    </main>
  );
}

export function SidebarTrigger({
  className,
  ...props
}: ComponentProps<typeof Button>) {
  const context = useSidebar();

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={context.toggleSidebar}
      aria-label="Toggle Sidebar"
      title="Toggle Sidebar (⌘B)"
      className={className}
      {...props}
    >
      <PanelLeft className="h-4 w-4" />
    </Button>
  );
}

export function SidebarHeader({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex shrink-0 flex-col gap-2 px-2.5 py-2.5", className)}>
      {children}
    </div>
  );
}

export function SidebarContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <ScrollArea className={cn("min-h-0 flex-1", className)}>
      <div className="px-2.5 py-1">{children}</div>
    </ScrollArea>
  );
}

export function SidebarFooter({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex shrink-0 flex-col gap-1.5 px-3 py-2.5", className)}>
      {children}
    </div>
  );
}

export function SidebarMobileClose({ className }: { className?: string }) {
  const { setOpenMobile } = useSidebar();

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setOpenMobile(false)}
      aria-label="Close sidebar"
      className={cn(
        "h-9 w-9 shrink-0 text-muted-foreground hover:text-sidebar-foreground md:hidden",
        className,
      )}
    >
      <X className="h-4 w-4" />
    </Button>
  );
}

export function RightSidebar({
  open,
  onClose,
  className,
  children,
}: {
  open: boolean;
  onClose?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      {/* Desktop collapsible right inset sidebar */}
      <aside
        data-side="right"
        data-state={open ? "expanded" : "collapsed"}
        data-variant="inset"
        className={cn(
          "hidden shrink-0 flex-col overflow-hidden bg-sidebar transition-[width,opacity] duration-200 ease-out lg:flex",
          open ? "w-80 opacity-100 xl:w-96" : "w-0 opacity-0",
          className,
        )}
      >
        <div className="flex h-full w-80 flex-col overflow-hidden py-2 pl-0 pr-2 xl:w-96">
          {children}
        </div>
      </aside>

      {/* Phone bottom sheet (< md) */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end md:hidden">
          <div
            className="fixed inset-0 bg-background/70 backdrop-blur-sm"
            onClick={onClose}
          />
          <aside className="relative z-10 flex max-h-[72dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-border bg-sidebar pb-[env(safe-area-inset-bottom)] shadow-lg">
            <div className="flex shrink-0 justify-center pt-2 pb-1">
              <div className="h-1 w-10 rounded-full bg-border" />
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {children}
            </div>
          </aside>
        </div>
      )}

      {/* Tablet slide-over drawer (md to < lg) */}
      {open && (
        <div className="fixed inset-0 z-50 hidden justify-end md:flex lg:hidden">
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm"
            onClick={onClose}
          />
          <aside className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-l border-border bg-sidebar pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-lg">
            {children}
          </aside>
        </div>
      )}
    </>
  );
}
