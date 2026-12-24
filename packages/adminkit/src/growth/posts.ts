/**
 * Posts: one piece of the product's own sourced content, cut for each place
 * it is posted.
 *
 * A post is something the product already teaches or shows, with its source,
 * written for one channel and carrying a link back to the page it is from.
 * Nothing is invented for marketing that the product does not hold.
 *
 * WHY NO MODEL AND NO TIMER. Posts are built from templates when the page
 * is opened: they cost nothing, are there at once, and the same content
 * gives the same post. The owner copies one, posts it, and marks it posted;
 * nothing is published by the machine.
 */

export const CHANNELS = ['x', 'linkedin', 'instagram'] as const;
export type Channel = (typeof CHANNELS)[number];

/** The most characters each channel shows without "more". */
export const LIMITS: Record<Channel, number> = { x: 280, linkedin: 1300, instagram: 2200 };

export type Post = {
  /** Stable for the same content and channel: keys the "posted" mark. */
  id: string;
  channel: Channel;
  /** The language the post is written in (BCP 47). */
  language: string;
  /** Who it is for, in the product's own words: "learners", "care-leads". */
  audience: string;
  body: string;
  /** Where the lesson is, already tracked. Inside `body` too. */
  link: string;
  /** Where the content's facts come from, for the owner to check before posting. */
  source: string;
};

export type PostProblem = 'too-long' | 'no-link' | 'unfilled-slot';

export function postProblems(post: Pick<Post, 'body' | 'channel' | 'link'>): PostProblem[] {
  const problems: PostProblem[] = [];
  // A link counts as 23 characters on X, whatever its length.
  const length =
    post.channel === 'x'
      ? post.body.replace(/https?:\/\/\S+/g, 'x'.repeat(23)).length
      : post.body.length;
  if (length > LIMITS[post.channel]) problems.push('too-long');
  if (!post.body.includes(post.link)) problems.push('no-link');
  if (/\{[a-z][a-zA-Z]*\}/.test(post.body)) problems.push('unfilled-slot');
  return problems;
}
