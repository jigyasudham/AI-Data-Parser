import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { X, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { PROVIDER_MODELS, type ModelInfo } from "@/components/ExtractionPanel";
import type { LLMProvider } from "@/components/ExtractionPanel";

export interface ComparisonSlot {
  id: string;
  provider: LLMProvider;
  model: string;
  apiKey: string;
}

interface ComparisonSlotCardProps {
  slot: ComparisonSlot;
  index: number;
  onUpdate: (id: string, updates: Partial<ComparisonSlot>) => void;
  onRemove: (id: string) => void;
  canRemove: boolean;
}

const PROVIDER_COLORS: Record<string, string> = {
  gemini: "bg-blue-100 text-blue-800",
  openai: "bg-green-100 text-green-800",
  anthropic: "bg-amber-100 text-amber-800",
};

export default function ComparisonSlotCard({ slot, index, onUpdate, onRemove, canRemove }: ComparisonSlotCardProps) {
  const [showKey, setShowKey] = useState(false);
  const models = PROVIDER_MODELS[slot.provider] || [];

  const handleProviderChange = (provider: string) => {
    onUpdate(slot.id, { provider: provider as LLMProvider, model: "" });
  };

  return (
    <Card className="relative">
      <CardContent className="pt-4 space-y-3">
        <div className="flex items-center justify-between">
          <Badge className={PROVIDER_COLORS[slot.provider] || ""}>
            Slot {index + 1}
          </Badge>
          {canRemove && (
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onRemove(slot.id)}>
              <X className="h-3 w-3" />
            </Button>
          )}
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Provider</Label>
          <Select value={slot.provider} onValueChange={handleProviderChange}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="gemini">Gemini (Google)</SelectItem>
              <SelectItem value="openai">OpenAI</SelectItem>
              <SelectItem value="anthropic">Claude (Anthropic)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {models.length > 0 && (
          <div className="space-y-1.5">
            <Label className="text-xs">Model</Label>
            <Select value={slot.model} onValueChange={(v) => onUpdate(slot.id, { model: v })}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder="Select model" />
              </SelectTrigger>
              <SelectContent>
                {models
                  .filter((m: ModelInfo) => m.modality?.includes("Text") || m.modality?.includes("Multimodal"))
                  .map((m: ModelInfo) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label className="text-xs">API Key</Label>
          <div className="flex gap-1">
            <Input
              type={showKey ? "text" : "password"}
              value={slot.apiKey}
              onChange={(e) => {
                const val = e.target.value;
                if (val.startsWith("sk-ant-") && val.includes(" : ")) {
                  const [key, model] = val.split(" : ").map(s => s.trim());
                  onUpdate(slot.id, { apiKey: key, model, provider: "anthropic" as LLMProvider });
                } else {
                  onUpdate(slot.id, { apiKey: val });
                }
              }}
              placeholder="Enter API key"
              className="h-8 text-sm"
            />
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setShowKey(!showKey)}>
              {showKey ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
