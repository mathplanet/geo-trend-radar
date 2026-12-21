export type Item = {
  id: number;
  url: string;
  url_hash: string;
  title: string;
  source: string | null;
  tier: string | null;
  source_type: string | null;
  published_at: string | null;
  matched_keywords: string[] | null;
  relevance_score: number | null;
  raw_summary: string | null;
  body_text: string | null;
  summary: string | null;
  cluster: string | null;
  insight: string | null;
  summary_en: string | null;
  cluster_en: string | null;
  insight_en: string | null;
  detail: string | null;
  detail_en: string | null;
  collected_at: string | null;
  relevant: boolean | null;
  categories: string[] | null;
};

export type OverviewPoint = {
  text: string;
  text_en?: string | null;
  item_ids: number[];
};

export type ClusterStorySectionKey =
  | "what_happened"
  | "confirmed_scope"
  | "seo_geo_impact"
  | "weekly_check";

export type ClusterStorySection = OverviewPoint & {
  key: ClusterStorySectionKey;
  heading: string | null;
  heading_en: string | null;
};

export type ClusterStory = {
  headline: string | null;
  headline_en: string | null;
  sections: ClusterStorySection[];
};

export type Digest = {
  id: number;
  week: string;
  headline_items: number[] | null;
  overview: string | null;
  overview_points: OverviewPoint[] | null;
  theme: string | null;
  category_insights: Record<string, string> | null;
  overview_en: string | null;
  category_insights_en: Record<string, string> | null;
  theme_en: string | null;
  cluster_stories: Record<string, ClusterStory> | null;
  created_at: string;
};

export type RequestStatus = "요청" | "진행 중" | "완료";

export type RequestItem = {
  id: number;
  content: string;
  author: string | null;
  author_id: string | null;
  status: RequestStatus;
  created_at: string;
};

export type ProfileStatus = "pending" | "approved" | "rejected";
export type ProfileRole = "user" | "admin";

export type Profile = {
  id: string;
  email: string;
  display_name: string | null;
  status: ProfileStatus;
  role: ProfileRole;
  created_at: string;
  chat_cleared_at: string | null;
};

export type ChatSource = {
  id: number;
  title: string;
  source: string | null;
  url: string;
  published_at: string | null;
};

export type ChatMessage = {
  id: number;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  sources: ChatSource[] | null;
  created_at: string;
};

export type AiUsageRow = {
  id: number;
  week: string;
  provider: string;
  total_tokens: number;
  share_pct: number;
  created_at: string;
};

export type ModelDetails = {
  context_length: number | null;
  pricing: { prompt: string | null; completion: string | null };
  modality: string | null;
  knowledge_cutoff: string | null;
  reasoning_supported: boolean;
};

export type ActiveModel = {
  id: number;
  provider: string;
  model_id: string;
  name: string;
  released_at: string | null;
  fetched_at: string;
  details: ModelDetails | null;
};
