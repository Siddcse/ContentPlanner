export const POST_STATUSES = [
  { value: 'idea', label: 'Idea' },
  { value: 'planned', label: 'Planned' },
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
  { value: 'cancelled', label: 'Cancelled' },
] as const;

export const CONTENT_CATEGORIES = [
  'General',
  'Educational',
  'Promotional',
  'Behind the Scenes',
  'Product Update',
  'Announcement',
  'Engagement',
  'Case Study',
  'Thought Leadership',
] as const;

export const POST_TYPES = [
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'carousel', label: 'Carousel' },
  { value: 'story', label: 'Story' },
  { value: 'reel', label: 'Reel' },
  { value: 'text', label: 'Text' },
] as const;

export const PLATFORMS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'twitter', label: 'X (Twitter)' },
  { value: 'pinterest', label: 'Pinterest' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'other', label: 'Other' },
] as const;

export const INDUSTRIES = [
  'Technology',
  'E-commerce',
  'Healthcare',
  'Finance',
  'Education',
  'Real Estate',
  'Food & Beverage',
  'Fashion & Beauty',
  'Travel & Hospitality',
  'Fitness & Wellness',
  'Entertainment & Media',
  'B2B SaaS',
  'Other',
] as const;

export const APPROVAL_STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'revision_requested', label: 'Revision Requested' },
] as const;

export const STAGE_OPTIONS = [
  'Not Started',
  '1st draft shared',
  'QC',
  'Final draft shared',
  'Needs iteration',
  'Final draft approval',
  'Ready to go live',
] as const;

export const STATUS_COLORS: Record<string, string> = {
  idea: 'bg-purple-100 text-purple-800 border-purple-200',
  planned: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  scheduled: 'bg-blue-100 text-blue-800 border-blue-200',
  published: 'bg-green-100 text-green-800 border-green-200',
  cancelled: 'bg-rose-100 text-rose-800 border-rose-200',
  pending_approval: 'bg-amber-100 text-amber-800 border-amber-200',
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  approved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  rejected: 'bg-red-100 text-red-800 border-red-200',
  revision_requested: 'bg-orange-100 text-orange-800 border-orange-200',
  publishing: 'bg-blue-100 text-blue-800 border-blue-200',
  failed: 'bg-rose-100 text-rose-800 border-rose-200',
};
