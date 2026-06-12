import { cn } from "@/lib/utils";
import { LayoutList, Settings, Plus } from "lucide-react";

type Tab = "transactions" | "settings";

interface BottomNavProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  onAddClick: () => void;
}

export default function BottomNav({ activeTab, onTabChange, onAddClick }: BottomNavProps) {
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-md border-t border-border safe-area-inset-bottom z-50">
      <nav className="flex items-center justify-around max-w-lg mx-auto h-16 relative">
        {/* Tab 1: Transactions */}
        <button
          onClick={() => onTabChange("transactions")}
          className={cn(
            "flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-colors no-select",
            activeTab === "transactions"
              ? "text-primary"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <LayoutList className="h-5 w-5" />
          <span className="text-[10px] font-medium">Txns</span>
        </button>

        {/* FAB — Add Transaction */}
        <div className="flex-1 flex items-center justify-center">
          <button
            onClick={onAddClick}
            className="absolute -top-5 w-14 h-14 rounded-full gradient-primary shadow-lg flex items-center justify-center text-primary-foreground hover:shadow-xl transition-shadow active:scale-95 no-select"
          >
            <Plus className="h-7 w-7" />
          </button>
        </div>

        {/* Tab 2: Settings */}
        <button
          onClick={() => onTabChange("settings")}
          className={cn(
            "flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-colors no-select",
            activeTab === "settings"
              ? "text-primary"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Settings className="h-5 w-5" />
          <span className="text-[10px] font-medium">Settings</span>
        </button>
      </nav>
    </div>
  );
}


