export interface PhoneFinderInputs {
  first_name?: string;
  last_name?: string;
  linkedin_id?: string;
  linkedin_profile_url?: string;
  company_name?: string;
  company_website?: string;
  job_title?: string;
  email?: string;
  city?: string;
}

export interface ProviderResponse {
  phone: string | null;
  status: 'found' | 'not found';
}

export interface CacheEntry {
  response: ProviderResponse;
  timestamp: number;
  keys: string[]; // all cache keys that map to this entry
}
