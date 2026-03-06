import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  BarChart3,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  TrendingUp,
  Cpu,
  DollarSign,
} from 'lucide-react';
import { useCostTracker } from '@/hooks/useCostTracker';
import { formatCost, formatTokens, UsageRecord } from '@/lib/modelPricing';

export function CostAnalytics() {
  const { records, summary, clearRecords, getRecentRecords } = useCostTracker();
  const [activeTab, setActiveTab] = useState('overview');

  const recentRecords = getRecentRecords(20);

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusIcon = (status: UsageRecord['status']) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-destructive" />;
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />;
      default:
        return <AlertCircle className="h-4 w-4 text-muted-foreground" />;
    }
  };

  if (records.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="text-center text-muted-foreground">
            <BarChart3 className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p>No usage data yet</p>
            <p className="text-sm">Run extractions to see cost analytics</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Cost Analytics
            </CardTitle>
            <CardDescription>
              Track your API usage and costs across all extraction runs
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (confirm('Clear all usage history?')) {
                clearRecords();
              }
            }}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            Clear
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="by-model">By Model</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4 mt-4">
            {/* Summary cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Card className="bg-primary/5 border-primary/20">
                <CardContent className="pt-4 pb-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <DollarSign className="h-4 w-4" />
                    Total Cost
                  </div>
                  <div className="text-xl font-bold text-primary">
                    {formatCost(summary.totalCost)}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4 pb-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <Cpu className="h-4 w-4" />
                    Input Tokens
                  </div>
                  <div className="text-xl font-bold">
                    {formatTokens(summary.totalInputTokens)}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4 pb-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <TrendingUp className="h-4 w-4" />
                    Output Tokens
                  </div>
                  <div className="text-xl font-bold">
                    {formatTokens(summary.totalOutputTokens)}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-4 pb-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                    <BarChart3 className="h-4 w-4" />
                    Total Runs
                  </div>
                  <div className="text-xl font-bold">
                    {summary.totalRequests}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Provider breakdown */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">By Provider</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Object.entries(summary.byProvider).map(([provider, data]) => (
                    <div
                      key={provider}
                      className="flex items-center justify-between py-2 border-b last:border-0"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="capitalize">
                          {provider}
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                          {data.requests} runs
                        </span>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">{formatCost(data.cost)}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatTokens(data.inputTokens + data.outputTokens)} tokens
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="by-model" className="mt-4">
            <ScrollArea className="h-[300px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Model</TableHead>
                    <TableHead className="text-right">Runs</TableHead>
                    <TableHead className="text-right">Tokens</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(summary.byModel)
                    .sort(([, a], [, b]) => b.cost - a.cost)
                    .map(([model, data]) => (
                      <TableRow key={model}>
                        <TableCell>
                          <Badge variant="secondary" className="font-mono text-xs">
                            {model}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">{data.requests}</TableCell>
                        <TableCell className="text-right">
                          {formatTokens(data.inputTokens + data.outputTokens)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCost(data.cost)}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="history" className="mt-4">
            <ScrollArea className="h-[300px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Document</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead className="text-right">Docs</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentRecords.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDate(record.timestamp)}
                      </TableCell>
                      <TableCell className="max-w-[150px] truncate">
                        {record.documentName}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-xs">
                          {record.model}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {record.documentCount}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCost(record.actualCost ?? record.estimatedCost)}
                      </TableCell>
                      <TableCell className="text-center">
                        {getStatusIcon(record.status)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
