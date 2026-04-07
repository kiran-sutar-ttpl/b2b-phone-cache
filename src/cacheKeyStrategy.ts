import { PhoneFinderInputs } from './types';

/**
 * Cache Key Strategy for Sparse Inputs
 *
 * The challenge: Request A may provide linkedin_url, Request B may provide
 * name + company_website for the SAME person. We need both to hit the same cache.
 *
 * Strategy: Generate MULTIPLE cache keys per request based on available data.
 * Each key represents a unique identifier "tier":
 *
 *   Tier 1 (strongest): linkedin_id — globally unique
 *   Tier 2: linkedin_profile_url — globally unique
 *   Tier 3: email — globally unique
 *   Tier 4: first_name + last_name + company_website — strong combo
 *   Tier 5: first_name + last_name + company_name — weaker combo
 *
 * On lookup: check ALL generated keys. If ANY hits the cache, it's a cache hit.
 * On store: save under ALL generated keys so future requests with different
 * input combos for the same person will hit the cache.
 */

function normalize(val: string | undefined): string {
  return (val || '').trim().toLowerCase();
}

function extractLinkedInId(url: string): string | undefined {
  // Extract the slug from linkedin URLs: /in/john-doe-123456789
  const match = url.match(/linkedin\.com\/in\/([^/?#]+)/);
  return match ? match[1] : undefined;
}

export function generateCacheKeys(inputs: PhoneFinderInputs): string[] {
  const keys: string[] = [];

  const firstName = normalize(inputs.first_name);
  const lastName = normalize(inputs.last_name);
  const linkedinId = normalize(inputs.linkedin_id);
  const linkedinUrl = normalize(inputs.linkedin_profile_url);
  const companyName = normalize(inputs.company_name);
  const companyWebsite = normalize(inputs.company_website);
  const email = normalize(inputs.email);

  // Tier 1: LinkedIn ID
  if (linkedinId) {
    keys.push(`lid:${linkedinId}`);
  }

  // Tier 2: LinkedIn Profile URL (extract slug for normalization)
  if (linkedinUrl) {
    const slug = extractLinkedInId(linkedinUrl);
    if (slug) {
      keys.push(`lurl:${slug.toLowerCase()}`);
    }
  }

  // Tier 3: Email
  if (email) {
    keys.push(`email:${email}`);
  }

  // Tier 4: Name + Company Website
  if (firstName && lastName && companyWebsite) {
    keys.push(`name_web:${firstName}|${lastName}|${companyWebsite}`);
  }

  // Tier 5: Name + Company Name
  if (firstName && lastName && companyName) {
    keys.push(`name_co:${firstName}|${lastName}|${companyName}`);
  }

  return keys;
}
