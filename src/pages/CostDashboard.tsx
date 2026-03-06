import { useState, useMemo } from 'react';
import type { ActiveView } from './Index';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
  Download,
  ArrowLeft,
  Bell,
  Target,
  FileText,
  PieChart,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useCostTracker } from '@/hooks/useCostTracker';
import { formatCost, formatTokens, UsageRecord } from '@/lib/modelPricing';

// Chart colors using CSS variables
const CHART_COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--chart-2, 160 60% 45%))',
  'hsl(var(--chart-3, 30 80% 55%))',
  'hsl(var(--chart-4, 280 65% 60%))',
  'hsl(var(--chart-5, 200 70% 50%))',
  'hsl(var(--chart-6, 340 75% 55%))',
];

const BUDGET_STORAGE_KEY = 'cost_budget_settings';

interface BudgetSettings {
  dailyBudget: number;
  monthlyBudget: number;
  alertThreshold: number; // Percentage (0-100)
  enabled: boolean;
}

function loadBudgetSettings(): BudgetSettings {
  const stored = localStorage.getItem(BUDGET_STORAGE_KEY);
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      // Fall through to default
    }
  }
  return {
    dailyBudget: 10,
    monthlyBudget: 100,
    alertThreshold: 80,
    enabled: false,
  };
}

function saveBudgetSettings(settings: BudgetSettings) {
  localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(settings));
}

interface CostDashboardProps {
  onNavigate?: (view: ActiveView) => void;
}

export default function CostDashboard({ onNavigate }: CostDashboardProps) {
  const { records, summary, clearRecords, getRecentRecords, getRecordsByDateRange } = useCostTracker();
  const [activeTab, setActiveTab] = useState('overview');
  const [budgetSettings, setBudgetSettings] = useState<BudgetSettings>(loadBudgetSettings);

  const recentRecords = getRecentRecords(50);

  // Calculate daily and monthly totals
  const { dailyTotal, monthlyTotal } = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const dailyRecords = records.filter(r => new Date(r.timestamp) >= startOfDay);
    const monthlyRecords = records.filter(r => new Date(r.timestamp) >= startOfMonth);

    return {
      dailyTotal: dailyRecords.reduce((sum, r) => sum + (r.actualCost ?? r.estimatedCost), 0),
      monthlyTotal: monthlyRecords.reduce((sum, r) => sum + (r.actualCost ?? r.estimatedCost), 0),
    };
  }, [records]);

  // Chart data: Daily cost trend (last 14 days)
  const dailyCostTrend = useMemo(() => {
    const days: { date: string; cost: number; tokens: number }[] = [];
    const now = new Date();
    
    for (let i = 13; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      
      const dayRecords = records.filter(r => {
        const recordDate = new Date(r.timestamp);
        return recordDate >= dayStart && recordDate < dayEnd;
      });
      
      days.push({
        date: dayStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        cost: dayRecords.reduce((sum, r) => sum + (r.actualCost ?? r.estimatedCost), 0),
        tokens: dayRecords.reduce((sum, r) => sum + r.inputTokens + r.outputTokens, 0),
      });
    }
    
    return days;
  }, [records]);

  // Chart data: Model distribution pie chart
  const modelDistribution = useMemo(() => {
    return Object.entries(summary.byModel)
      .map(([model, data]) => ({
        name: model,
        value: data.cost,
        requests: data.requests,
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6); // Top 6 models
  }, [summary.byModel]);

  // Chart data: Provider comparison
  const providerComparison = useMemo(() => {
    return Object.entries(summary.byProvider).map(([provider, data]) => ({
      name: provider.charAt(0).toUpperCase() + provider.slice(1),
      cost: data.cost,
      requests: data.requests,
      inputTokens: data.inputTokens,
      outputTokens: data.outputTokens,
    }));
  }, [summary.byProvider]);

  // Chart data: Hourly usage today
  const hourlyUsageToday = useMemo(() => {
    const hours: { hour: string; cost: number }[] = [];
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    for (let h = 0; h < 24; h++) {
      const hourStart = new Date(startOfDay);
      hourStart.setHours(h);
      const hourEnd = new Date(hourStart);
      hourEnd.setHours(h + 1);
      
      const hourRecords = records.filter(r => {
        const recordDate = new Date(r.timestamp);
        return recordDate >= hourStart && recordDate < hourEnd;
      });
      
      hours.push({
        hour: `${h.toString().padStart(2, '0')}:00`,
        cost: hourRecords.reduce((sum, r) => sum + (r.actualCost ?? r.estimatedCost), 0),
      });
    }
    
    return hours;
  }, [records]);

  // Chart data: Weekly comparison (last 4 weeks)
  const weeklyComparison = useMemo(() => {
    const weeks: { week: string; cost: number; tokens: number; inputTokens: number; outputTokens: number }[] = [];
    const now = new Date();
    
    for (let w = 3; w >= 0; w--) {
      const weekEnd = new Date(now);
      weekEnd.setDate(weekEnd.getDate() - (w * 7));
      const weekStart = new Date(weekEnd);
      weekStart.setDate(weekStart.getDate() - 7);
      
      const weekRecords = records.filter(r => {
        const recordDate = new Date(r.timestamp);
        return recordDate >= weekStart && recordDate < weekEnd;
      });
      
      weeks.push({
        week: `Week ${4 - w}`,
        cost: weekRecords.reduce((sum, r) => sum + (r.actualCost ?? r.estimatedCost), 0),
        tokens: weekRecords.reduce((sum, r) => sum + r.inputTokens + r.outputTokens, 0),
        inputTokens: weekRecords.reduce((sum, r) => sum + r.inputTokens, 0),
        outputTokens: weekRecords.reduce((sum, r) => sum + r.outputTokens, 0),
      });
    }
    
    return weeks;
  }, [records]);

  // Chart data: Monthly comparison (last 6 months)
  const monthlyComparison = useMemo(() => {
    const months: { month: string; cost: number; tokens: number; inputTokens: number; outputTokens: number }[] = [];
    const now = new Date();
    
    for (let m = 5; m >= 0; m--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - m + 1, 0, 23, 59, 59);
      
      const monthRecords = records.filter(r => {
        const recordDate = new Date(r.timestamp);
        return recordDate >= monthStart && recordDate <= monthEnd;
      });
      
      months.push({
        month: monthStart.toLocaleDateString('en-US', { month: 'short' }),
        cost: monthRecords.reduce((sum, r) => sum + (r.actualCost ?? r.estimatedCost), 0),
        tokens: monthRecords.reduce((sum, r) => sum + r.inputTokens + r.outputTokens, 0),
        inputTokens: monthRecords.reduce((sum, r) => sum + r.inputTokens, 0),
        outputTokens: monthRecords.reduce((sum, r) => sum + r.outputTokens, 0),
      });
    }
    
    return months;
  }, [records]);

  // Chart data: Daily token distribution (last 14 days)
  const dailyTokenDistribution = useMemo(() => {
    const days: { date: string; inputTokens: number; outputTokens: number }[] = [];
    const now = new Date();
    
    for (let i = 13; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      
      const dayRecords = records.filter(r => {
        const recordDate = new Date(r.timestamp);
        return recordDate >= dayStart && recordDate < dayEnd;
      });
      
      days.push({
        date: dayStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        inputTokens: dayRecords.reduce((sum, r) => sum + r.inputTokens, 0),
        outputTokens: dayRecords.reduce((sum, r) => sum + r.outputTokens, 0),
      });
    }
    
    return days;
  }, [records]);

  // Budget alerts
  const budgetAlerts = useMemo(() => {
    if (!budgetSettings.enabled) return [];
    const alerts: { type: 'warning' | 'danger'; message: string }[] = [];
    
    const dailyPercent = (dailyTotal / budgetSettings.dailyBudget) * 100;
    const monthlyPercent = (monthlyTotal / budgetSettings.monthlyBudget) * 100;

    if (dailyPercent >= 100) {
      alerts.push({ type: 'danger', message: `Daily budget exceeded! (${formatCost(dailyTotal)} / ${formatCost(budgetSettings.dailyBudget)})` });
    } else if (dailyPercent >= budgetSettings.alertThreshold) {
      alerts.push({ type: 'warning', message: `Daily budget at ${Math.round(dailyPercent)}% (${formatCost(dailyTotal)} / ${formatCost(budgetSettings.dailyBudget)})` });
    }

    if (monthlyPercent >= 100) {
      alerts.push({ type: 'danger', message: `Monthly budget exceeded! (${formatCost(monthlyTotal)} / ${formatCost(budgetSettings.monthlyBudget)})` });
    } else if (monthlyPercent >= budgetSettings.alertThreshold) {
      alerts.push({ type: 'warning', message: `Monthly budget at ${Math.round(monthlyPercent)}% (${formatCost(monthlyTotal)} / ${formatCost(budgetSettings.monthlyBudget)})` });
    }

    return alerts;
  }, [budgetSettings, dailyTotal, monthlyTotal]);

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

  const handleUpdateBudget = (field: keyof BudgetSettings, value: number | boolean) => {
    const updated = { ...budgetSettings, [field]: value };
    setBudgetSettings(updated);
    saveBudgetSettings(updated);
  };

  const exportReportCSV = () => {
    const headers = ['Date', 'Document', 'Provider', 'Model', 'Documents', 'Input Tokens', 'Output Tokens', 'Estimated Cost', 'Actual Cost', 'Status'];
    const rows = records.map(r => [
      new Date(r.timestamp).toISOString(),
      r.documentName,
      r.provider,
      r.model,
      r.documentCount,
      r.inputTokens,
      r.outputTokens,
      r.estimatedCost.toFixed(4),
      r.actualCost?.toFixed(4) ?? '',
      r.status,
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `cost_report_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const exportReportJSON = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      summary: {
        totalCost: summary.totalCost,
        totalInputTokens: summary.totalInputTokens,
        totalOutputTokens: summary.totalOutputTokens,
        totalRequests: summary.totalRequests,
        byProvider: summary.byProvider,
        byModel: summary.byModel,
      },
      records: records,
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `cost_report_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="sm" onClick={() => onNavigate?.("extraction")}>
                <ArrowLeft className="h-4 w-4 mr-1" />
                Back
              </Button>
              <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
                <BarChart3 className="h-8 w-8 text-primary" />
                Cost Dashboard
              </h1>
            </div>
            <p className="text-muted-foreground ml-24">
              Track API usage, analyze costs, and manage budgets
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportReportCSV}>
              <Download className="h-4 w-4 mr-1" />
              Export CSV
            </Button>
            <Button variant="outline" onClick={exportReportJSON}>
              <FileText className="h-4 w-4 mr-1" />
              Export JSON
            </Button>
          </div>
        </div>

        {/* Budget Alerts */}
        {budgetAlerts.length > 0 && (
          <div className="space-y-2">
            {budgetAlerts.map((alert, idx) => (
              <Alert key={idx} variant={alert.type === 'danger' ? 'destructive' : 'default'} className={alert.type === 'warning' ? 'border-yellow-500 bg-yellow-500/10' : ''}>
                <Bell className="h-4 w-4" />
                <AlertDescription>{alert.message}</AlertDescription>
              </Alert>
            ))}
          </div>
        )}

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card className="bg-primary/5 border-primary/20">
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <DollarSign className="h-4 w-4" />
                Total Cost
              </div>
              <div className="text-2xl font-bold text-primary">
                {formatCost(summary.totalCost)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Target className="h-4 w-4" />
                Today
              </div>
              <div className="text-2xl font-bold">
                {formatCost(dailyTotal)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <TrendingUp className="h-4 w-4" />
                This Month
              </div>
              <div className="text-2xl font-bold">
                {formatCost(monthlyTotal)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Cpu className="h-4 w-4" />
                Total Tokens
              </div>
              <div className="text-2xl font-bold">
                {formatTokens(summary.totalInputTokens + summary.totalOutputTokens)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <BarChart3 className="h-4 w-4" />
                Total Runs
              </div>
              <div className="text-2xl font-bold">
                {summary.totalRequests}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="by-model">By Model</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="budget">Budget Alerts</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4 mt-4">
            {records.length === 0 ? (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center text-muted-foreground py-8">
                    <BarChart3 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p className="text-lg font-medium">No usage data yet</p>
                    <p className="text-sm">Run extractions to see cost analytics</p>
                    <Button className="mt-4" onClick={() => onNavigate?.("extraction")}>Go to Extraction Panel</Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Cost Trend Chart - Last 14 Days */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-primary" />
                      Cost Trend (Last 14 Days)
                    </CardTitle>
                    <CardDescription>Daily spending over the past two weeks</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[250px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={dailyCostTrend}>
                          <defs>
                            <linearGradient id="colorCost" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                          <XAxis 
                            dataKey="date" 
                            tick={{ fontSize: 12 }}
                            tickLine={false}
                            axisLine={false}
                            className="fill-muted-foreground"
                          />
                          <YAxis 
                            tick={{ fontSize: 12 }}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(value) => `$${value.toFixed(2)}`}
                            className="fill-muted-foreground"
                          />
                          <Tooltip 
                            contentStyle={{ 
                              backgroundColor: 'hsl(var(--popover))', 
                              border: '1px solid hsl(var(--border))',
                              borderRadius: '8px',
                              color: 'hsl(var(--popover-foreground))'
                            }}
                            formatter={(value: number) => [`$${value.toFixed(4)}`, 'Cost']}
                          />
                          <Area
                            type="monotone"
                            dataKey="cost"
                            stroke="hsl(var(--primary))"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorCost)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                {/* Charts Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Model Distribution Pie Chart */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <PieChart className="h-5 w-5 text-primary" />
                        Cost by Model
                      </CardTitle>
                      <CardDescription>Distribution of spending across models</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[250px]">
                        {modelDistribution.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <RechartsPieChart>
                              <Pie
                                data={modelDistribution}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={90}
                                paddingAngle={2}
                                dataKey="value"
                                label={({ name, percent }) => `${name.substring(0, 12)}${name.length > 12 ? '...' : ''} ${(percent * 100).toFixed(0)}%`}
                                labelLine={false}
                              >
                                {modelDistribution.map((_, index) => (
                                  <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip
                                contentStyle={{ 
                                  backgroundColor: 'hsl(var(--popover))', 
                                  border: '1px solid hsl(var(--border))',
                                  borderRadius: '8px',
                                  color: 'hsl(var(--popover-foreground))'
                                }}
                                formatter={(value: number, name: string) => [`$${value.toFixed(4)}`, name]}
                              />
                            </RechartsPieChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="flex items-center justify-center h-full text-muted-foreground">
                            No model data available
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Provider Comparison Bar Chart */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <BarChart3 className="h-5 w-5 text-primary" />
                        Provider Comparison
                      </CardTitle>
                      <CardDescription>Cost and usage by provider</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[250px]">
                        {providerComparison.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={providerComparison} layout="vertical">
                              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" horizontal={false} />
                              <XAxis 
                                type="number"
                                tick={{ fontSize: 12 }}
                                tickLine={false}
                                axisLine={false}
                                tickFormatter={(value) => `$${value.toFixed(2)}`}
                                className="fill-muted-foreground"
                              />
                              <YAxis 
                                type="category"
                                dataKey="name"
                                tick={{ fontSize: 12 }}
                                tickLine={false}
                                axisLine={false}
                                width={80}
                                className="fill-muted-foreground"
                              />
                              <Tooltip
                                contentStyle={{ 
                                  backgroundColor: 'hsl(var(--popover))', 
                                  border: '1px solid hsl(var(--border))',
                                  borderRadius: '8px',
                                  color: 'hsl(var(--popover-foreground))'
                                }}
                                formatter={(value: number) => [`$${value.toFixed(4)}`, 'Cost']}
                              />
                              <Bar 
                                dataKey="cost" 
                                fill="hsl(var(--primary))"
                                radius={[0, 4, 4, 0]}
                              />
                            </BarChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="flex items-center justify-center h-full text-muted-foreground">
                            No provider data available
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Today's Hourly Usage */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Clock className="h-5 w-5 text-primary" />
                      Today's Usage by Hour
                    </CardTitle>
                    <CardDescription>Hourly spending distribution for today</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[200px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={hourlyUsageToday}>
                          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                          <XAxis 
                            dataKey="hour"
                            tick={{ fontSize: 10 }}
                            tickLine={false}
                            axisLine={false}
                            interval={2}
                            className="fill-muted-foreground"
                          />
                          <YAxis
                            tick={{ fontSize: 10 }}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(value) => value > 0 ? `$${value.toFixed(2)}` : ''}
                            className="fill-muted-foreground"
                          />
                          <Tooltip
                            contentStyle={{ 
                              backgroundColor: 'hsl(var(--popover))', 
                              border: '1px solid hsl(var(--border))',
                              borderRadius: '8px',
                              color: 'hsl(var(--popover-foreground))'
                            }}
                            formatter={(value: number) => [`$${value.toFixed(4)}`, 'Cost']}
                          />
                          <Bar 
                            dataKey="cost" 
                            fill="hsl(var(--primary))"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                {/* Weekly and Monthly Comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Weekly Comparison */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <BarChart3 className="h-5 w-5 text-primary" />
                        Weekly Comparison
                      </CardTitle>
                      <CardDescription>Cost comparison over the last 4 weeks</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[200px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={weeklyComparison}>
                            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                            <XAxis 
                              dataKey="week"
                              tick={{ fontSize: 12 }}
                              tickLine={false}
                              axisLine={false}
                              className="fill-muted-foreground"
                            />
                            <YAxis
                              tick={{ fontSize: 12 }}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={(value) => `$${value.toFixed(2)}`}
                              className="fill-muted-foreground"
                            />
                            <Tooltip
                              contentStyle={{ 
                                backgroundColor: 'hsl(var(--popover))', 
                                border: '1px solid hsl(var(--border))',
                                borderRadius: '8px',
                                color: 'hsl(var(--popover-foreground))'
                              }}
                              formatter={(value: number, name: string) => {
                                if (name === 'cost') return [`$${value.toFixed(4)}`, 'Cost'];
                                return [formatTokens(value), name === 'inputTokens' ? 'Input Tokens' : 'Output Tokens'];
                              }}
                            />
                            <Legend />
                            <Bar 
                              dataKey="cost" 
                              fill="hsl(var(--primary))"
                              radius={[4, 4, 0, 0]}
                              name="Cost"
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Monthly Comparison */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary" />
                        Monthly Comparison
                      </CardTitle>
                      <CardDescription>Cost trends over the last 6 months</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[200px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={monthlyComparison}>
                            <defs>
                              <linearGradient id="colorMonthly" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="hsl(var(--chart-2, 160 60% 45%))" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="hsl(var(--chart-2, 160 60% 45%))" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                            <XAxis 
                              dataKey="month"
                              tick={{ fontSize: 12 }}
                              tickLine={false}
                              axisLine={false}
                              className="fill-muted-foreground"
                            />
                            <YAxis
                              tick={{ fontSize: 12 }}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={(value) => `$${value.toFixed(2)}`}
                              className="fill-muted-foreground"
                            />
                            <Tooltip
                              contentStyle={{ 
                                backgroundColor: 'hsl(var(--popover))', 
                                border: '1px solid hsl(var(--border))',
                                borderRadius: '8px',
                                color: 'hsl(var(--popover-foreground))'
                              }}
                              formatter={(value: number) => [`$${value.toFixed(4)}`, 'Cost']}
                            />
                            <Area
                              type="monotone"
                              dataKey="cost"
                              stroke="hsl(var(--chart-2, 160 60% 45%))"
                              strokeWidth={2}
                              fillOpacity={1}
                              fill="url(#colorMonthly)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Token Usage Distribution Charts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Daily Token Distribution (Input vs Output) */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Cpu className="h-5 w-5 text-primary" />
                        Token Usage (Last 14 Days)
                      </CardTitle>
                      <CardDescription>Input vs Output token distribution over time</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[250px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={dailyTokenDistribution}>
                            <defs>
                              <linearGradient id="colorInput" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.4}/>
                                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                              </linearGradient>
                              <linearGradient id="colorOutput" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="hsl(var(--chart-3, 30 80% 55%))" stopOpacity={0.4}/>
                                <stop offset="95%" stopColor="hsl(var(--chart-3, 30 80% 55%))" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                            <XAxis 
                              dataKey="date"
                              tick={{ fontSize: 10 }}
                              tickLine={false}
                              axisLine={false}
                              className="fill-muted-foreground"
                            />
                            <YAxis
                              tick={{ fontSize: 10 }}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={(value) => formatTokens(value)}
                              className="fill-muted-foreground"
                            />
                            <Tooltip
                              contentStyle={{ 
                                backgroundColor: 'hsl(var(--popover))', 
                                border: '1px solid hsl(var(--border))',
                                borderRadius: '8px',
                                color: 'hsl(var(--popover-foreground))'
                              }}
                              formatter={(value: number, name: string) => [
                                formatTokens(value), 
                                name === 'inputTokens' ? 'Input Tokens' : 'Output Tokens'
                              ]}
                            />
                            <Legend formatter={(value) => value === 'inputTokens' ? 'Input Tokens' : 'Output Tokens'} />
                            <Area
                              type="monotone"
                              dataKey="inputTokens"
                              stackId="1"
                              stroke="hsl(var(--primary))"
                              strokeWidth={2}
                              fillOpacity={1}
                              fill="url(#colorInput)"
                            />
                            <Area
                              type="monotone"
                              dataKey="outputTokens"
                              stackId="1"
                              stroke="hsl(var(--chart-3, 30 80% 55%))"
                              strokeWidth={2}
                              fillOpacity={1}
                              fill="url(#colorOutput)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Weekly Token Comparison */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <BarChart3 className="h-5 w-5 text-primary" />
                        Weekly Token Usage
                      </CardTitle>
                      <CardDescription>Input vs Output tokens per week</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-[250px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={weeklyComparison}>
                            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                            <XAxis 
                              dataKey="week"
                              tick={{ fontSize: 12 }}
                              tickLine={false}
                              axisLine={false}
                              className="fill-muted-foreground"
                            />
                            <YAxis
                              tick={{ fontSize: 10 }}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={(value) => formatTokens(value)}
                              className="fill-muted-foreground"
                            />
                            <Tooltip
                              contentStyle={{ 
                                backgroundColor: 'hsl(var(--popover))', 
                                border: '1px solid hsl(var(--border))',
                                borderRadius: '8px',
                                color: 'hsl(var(--popover-foreground))'
                              }}
                              formatter={(value: number, name: string) => [
                                formatTokens(value), 
                                name === 'inputTokens' ? 'Input Tokens' : 'Output Tokens'
                              ]}
                            />
                            <Legend formatter={(value) => value === 'inputTokens' ? 'Input Tokens' : 'Output Tokens'} />
                            <Bar 
                              dataKey="inputTokens" 
                              fill="hsl(var(--primary))"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar 
                              dataKey="outputTokens" 
                              fill="hsl(var(--chart-3, 30 80% 55%))"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Provider breakdown list */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">Provider Details</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {Object.entries(summary.byProvider).map(([provider, data]) => (
                        <div
                          key={provider}
                          className="flex items-center justify-between py-3 border-b last:border-0"
                        >
                          <div className="flex items-center gap-3">
                            <Badge variant="outline" className="capitalize text-sm px-3 py-1">
                              {provider}
                            </Badge>
                            <span className="text-muted-foreground">
                              {data.requests} runs
                            </span>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-lg">{formatCost(data.cost)}</div>
                            <div className="text-xs text-muted-foreground">
                              {formatTokens(data.inputTokens)} in / {formatTokens(data.outputTokens)} out
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Cost per document average */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">Averages</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="text-center p-4 bg-muted/50 rounded-lg">
                        <div className="text-2xl font-bold text-primary">
                          {summary.totalRequests > 0 ? formatCost(summary.totalCost / summary.totalRequests) : '$0.00'}
                        </div>
                        <div className="text-sm text-muted-foreground">Avg. Cost per Run</div>
                      </div>
                      <div className="text-center p-4 bg-muted/50 rounded-lg">
                        <div className="text-2xl font-bold">
                          {summary.totalRequests > 0 ? formatTokens(Math.round(summary.totalInputTokens / summary.totalRequests)) : '0'}
                        </div>
                        <div className="text-sm text-muted-foreground">Avg. Input Tokens</div>
                      </div>
                      <div className="text-center p-4 bg-muted/50 rounded-lg">
                        <div className="text-2xl font-bold">
                          {summary.totalRequests > 0 ? formatTokens(Math.round(summary.totalOutputTokens / summary.totalRequests)) : '0'}
                        </div>
                        <div className="text-sm text-muted-foreground">Avg. Output Tokens</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          <TabsContent value="by-model" className="mt-4">
            <Card>
              <CardContent className="pt-4">
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Model</TableHead>
                        <TableHead>Provider</TableHead>
                        <TableHead className="text-right">Runs</TableHead>
                        <TableHead className="text-right">Input Tokens</TableHead>
                        <TableHead className="text-right">Output Tokens</TableHead>
                        <TableHead className="text-right">Cost</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {Object.entries(summary.byModel)
                        .sort(([, a], [, b]) => b.cost - a.cost)
                        .map(([model, data]) => {
                          // Find provider from records
                          const modelRecord = records.find(r => r.model === model);
                          return (
                            <TableRow key={model}>
                              <TableCell>
                                <Badge variant="secondary" className="font-mono text-xs">
                                  {model}
                                </Badge>
                              </TableCell>
                              <TableCell className="capitalize">
                                {modelRecord?.provider || '-'}
                              </TableCell>
                              <TableCell className="text-right">{data.requests}</TableCell>
                              <TableCell className="text-right">
                                {formatTokens(data.inputTokens)}
                              </TableCell>
                              <TableCell className="text-right">
                                {formatTokens(data.outputTokens)}
                              </TableCell>
                              <TableCell className="text-right font-semibold">
                                {formatCost(data.cost)}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history" className="mt-4">
            <Card>
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-lg">Extraction History</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (confirm('Clear all usage history? This cannot be undone.')) {
                      clearRecords();
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  Clear All
                </Button>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Document</TableHead>
                        <TableHead>Model</TableHead>
                        <TableHead className="text-right">Docs</TableHead>
                        <TableHead className="text-right">Tokens</TableHead>
                        <TableHead className="text-right">Cost</TableHead>
                        <TableHead className="text-center">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentRecords.map((record) => (
                        <TableRow key={record.id}>
                          <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                            {formatDate(record.timestamp)}
                          </TableCell>
                          <TableCell className="max-w-[200px] truncate font-medium">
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
                          <TableCell className="text-right text-sm">
                            {formatTokens(record.inputTokens + record.outputTokens)}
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
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="budget" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  Budget Alerts
                </CardTitle>
                <CardDescription>
                  Set spending limits and receive alerts when approaching thresholds
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-center gap-4">
                  <input
                    type="checkbox"
                    id="budgetEnabled"
                    checked={budgetSettings.enabled}
                    onChange={(e) => handleUpdateBudget('enabled', e.target.checked)}
                    className="rounded border-border h-5 w-5"
                  />
                  <Label htmlFor="budgetEnabled" className="text-base cursor-pointer">
                    Enable budget alerts
                  </Label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="dailyBudget">Daily Budget ($)</Label>
                    <Input
                      id="dailyBudget"
                      type="number"
                      step="0.01"
                      min="0"
                      value={budgetSettings.dailyBudget}
                      onChange={(e) => handleUpdateBudget('dailyBudget', parseFloat(e.target.value) || 0)}
                      disabled={!budgetSettings.enabled}
                    />
                    <div className="text-xs text-muted-foreground">
                      Today: {formatCost(dailyTotal)} / {formatCost(budgetSettings.dailyBudget)}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="monthlyBudget">Monthly Budget ($)</Label>
                    <Input
                      id="monthlyBudget"
                      type="number"
                      step="0.01"
                      min="0"
                      value={budgetSettings.monthlyBudget}
                      onChange={(e) => handleUpdateBudget('monthlyBudget', parseFloat(e.target.value) || 0)}
                      disabled={!budgetSettings.enabled}
                    />
                    <div className="text-xs text-muted-foreground">
                      This month: {formatCost(monthlyTotal)} / {formatCost(budgetSettings.monthlyBudget)}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="alertThreshold">Alert Threshold (%)</Label>
                    <Input
                      id="alertThreshold"
                      type="number"
                      min="0"
                      max="100"
                      value={budgetSettings.alertThreshold}
                      onChange={(e) => handleUpdateBudget('alertThreshold', parseInt(e.target.value) || 80)}
                      disabled={!budgetSettings.enabled}
                    />
                    <div className="text-xs text-muted-foreground">
                      Alert when spending reaches this % of budget
                    </div>
                  </div>
                </div>

                {budgetSettings.enabled && (
                  <div className="p-4 bg-muted/50 rounded-lg space-y-3">
                    <h4 className="font-medium">Budget Progress</h4>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Daily</span>
                        <span>{Math.round((dailyTotal / budgetSettings.dailyBudget) * 100)}%</span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div 
                          className={`h-full transition-all ${(dailyTotal / budgetSettings.dailyBudget) >= 1 ? 'bg-destructive' : (dailyTotal / budgetSettings.dailyBudget) >= budgetSettings.alertThreshold / 100 ? 'bg-yellow-500' : 'bg-primary'}`}
                          style={{ width: `${Math.min(100, (dailyTotal / budgetSettings.dailyBudget) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Monthly</span>
                        <span>{Math.round((monthlyTotal / budgetSettings.monthlyBudget) * 100)}%</span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div 
                          className={`h-full transition-all ${(monthlyTotal / budgetSettings.monthlyBudget) >= 1 ? 'bg-destructive' : (monthlyTotal / budgetSettings.monthlyBudget) >= budgetSettings.alertThreshold / 100 ? 'bg-yellow-500' : 'bg-primary'}`}
                          style={{ width: `${Math.min(100, (monthlyTotal / budgetSettings.monthlyBudget) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
