// @ts-check
// TEST FIXTURE: reads STRIPE_KEY with no guard or default, so startup crashes when it is unset.
export const stripeKey = /** @type {string} */ (process.env.STRIPE_KEY).trim();
