/**
 * The learning engines, free of any one language and of any one product's
 * question types.
 *
 *   distance  how far a word of a taught variety is from the language the
 *             learner already has, and what the other languages they know
 *             give away or mislead on
 *   memory    when a question comes back: FSRS-5 scheduling on a plain card
 */
export * from "./distance.js";
export * from "./memory.js";
