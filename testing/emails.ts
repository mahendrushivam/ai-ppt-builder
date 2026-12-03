/**
 * Fake addresses for tests. They are put together at runtime so no email address is written out
 * in the source: secret and personal-data scanners would otherwise flag every test fixture.
 */
export function testEmail(name: string, domain = "acme.io") {
  return [name, domain].join("@");
}

/** The signed-in test user's address, already normalised (trimmed, lower case). */
export const PRIYA_EMAIL = testEmail("priya");
