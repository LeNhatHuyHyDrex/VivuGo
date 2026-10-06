export type AiToolName = 'catalog.search' | 'catalog.get' | 'weather.get' | 'availability.get' | 'ranking.score';
export type ProvenanceFreshness = 'FRESH' | 'STALE' | 'UNKNOWN';

export interface ToolProvenance { source: string; freshness: ProvenanceFreshness; fetchedAt: string; providerRef?: string; }
export interface ToolResult<T> { tool: AiToolName; data: T; provenance: ToolProvenance; traceId: string; }
export interface PlannerRequest { destination: string; startDate: string; endDate: string; travelers: number; budgetMinor: number; currency: 'VND'; preferences: string[]; transport: 'WALK' | 'MOTORBIKE' | 'CAR' | 'PUBLIC_TRANSIT'; entityIds?: string[]; }
export interface PlannerItem { entityId: string; title: string; type: 'PLACE' | 'RESTAURANT' | 'ACCOMMODATION'; date: string; startTime: string; endTime: string; estimatedCostMinor: number; source: ToolProvenance; }
export interface ItineraryPlan { version: 1; request: PlannerRequest; days: Array<{ date: string; items: PlannerItem[]; weather?: { condition: string; temperatureC: number; source: ToolProvenance }; }>; totalEstimatedCostMinor: number; warnings: string[]; generatedAt: string; }
