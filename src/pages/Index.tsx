import { useState } from "react";
import ExtractionPanel from "@/components/ExtractionPanel";
import CostDashboard from "./CostDashboard";
import AIComparison from "./AIComparison";

export type ActiveView = "extraction" | "cost-dashboard" | "ai-comparison";

const Index = () => {
  const [activeView, setActiveView] = useState<ActiveView>("extraction");

  return (
    <>
      {/* ExtractionPanel is always mounted (hidden when not active) so extraction keeps running */}
      <div className={activeView !== "extraction" ? "hidden" : ""}>
        <ExtractionPanel onNavigate={setActiveView} />
      </div>
      <div className={activeView !== "cost-dashboard" ? "hidden" : ""}>
        <CostDashboard onNavigate={setActiveView} />
      </div>
      <div className={activeView !== "ai-comparison" ? "hidden" : ""}>
        <AIComparison onNavigate={setActiveView} />
      </div>
    </>
  );
};

export default Index;
