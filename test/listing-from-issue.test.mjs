import test from "node:test";
import assert from "node:assert/strict";
import { parseIssueForm } from "../site/assets/listing-rules.js";
import { appliedComment, buildChange, previewComment, retitle } from "../scripts/listing-from-issue.mjs";

const readme = `## Table of index
- [Software Companies](#software-companies)
- [Education](#education)

## Software Companies
- [Alpha Labs](https://alpha.example.com/) - Builds useful software.
- [Gamma Soft](https://gamma.example.com/) - Makes accounting tools.

## Education
- [Learn Nepal](https://learn.example.com/) - Technology education resources.

## Contributors
`;

function issueBody(fields) {
  const labels = {
    changeType: "Change type",
    existingUrl: "Existing listing URL",
    name: "Listing name",
    url: "Primary URL",
    category: "Category",
    description: "Proposed description or reason"
  };
  return Object.entries(labels)
    .map(([key, label]) => `### ${label}\n\n${fields[key] ?? "_No response_"}\n`)
    .concat("### Submission checks\n\n- [X] I checked that this URL is not already listed.\n")
    .join("\n");
}

const add = {
  changeType: "Add a listing",
  name: "Beta Works",
  url: "https://beta.example.com/",
  category: "Software Companies",
  description: "Builds payment software\nfor local businesses."
};

test("parses issue form sections and treats _No response_ as empty", () => {
  const fields = parseIssueForm(issueBody(add));
  assert.equal(fields.changeType, "Add a listing");
  assert.equal(fields.existingUrl, "");
  assert.equal(fields.name, "Beta Works");
});

test("adds a listing in alphabetical order", () => {
  const result = buildChange(parseIssueForm(issueBody(add)), readme);
  assert.deepEqual(result.errors, []);
  assert.equal(result.summary, "Add listing: Beta Works");
  const lines = result.readme.split("\n");
  const index = lines.indexOf("- [Beta Works](https://beta.example.com/) - Builds payment software for local businesses.");
  assert.equal(lines[index - 1], "- [Alpha Labs](https://alpha.example.com/) - Builds useful software.");
  assert.equal(lines[index + 1], "- [Gamma Soft](https://gamma.example.com/) - Makes accounting tools.");
});

test("adds a listing at the end of a category", () => {
  const result = buildChange({ ...add, name: "Zeta", url: "https://zeta.example.com/", category: "Education" }, readme);
  assert.deepEqual(result.errors, []);
  assert.match(result.readme, /Technology education resources\.\n- \[Zeta\]/);
});

test("rejects duplicates, non-https URLs and markdown in fields", () => {
  const duplicate = buildChange({ ...add, url: "https://alpha.example.com" }, readme);
  assert.ok(duplicate.errors.some((error) => error.includes("duplicates the listing URL")));

  const insecure = buildChange({ ...add, url: "http://beta.example.com/" }, readme);
  assert.ok(insecure.errors.some((error) => error.includes("must use https")));

  const injected = buildChange({ ...add, name: "Evil](https://x.test) - [x", description: "See https://spam.test now" }, readme);
  assert.ok(injected.errors.some((error) => error.startsWith("Listing name cannot contain")));
  assert.ok(injected.errors.some((error) => error.startsWith("Description cannot contain")));
  assert.equal(injected.readme, readme);
});

test("warns when the domain is already listed", () => {
  const result = buildChange({ ...add, url: "https://alpha.example.com/careers" }, readme);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings[0].includes("Alpha Labs"));
});

test("updates and moves an existing listing by its URL", () => {
  const result = buildChange(
    {
      changeType: "Update a listing",
      existingUrl: "https://gamma.example.com",
      name: "Gamma Academy",
      url: "https://gamma.example.com/",
      category: "Education",
      description: "Teaches accounting software."
    },
    readme
  );
  assert.deepEqual(result.errors, []);
  assert.ok(!result.readme.includes("Gamma Soft"));
  assert.match(result.readme, /## Education\n- \[Gamma Academy\]/);
});

test("removes a listing and refuses unknown URLs", () => {
  const removed = buildChange(
    { changeType: "Remove a listing", existingUrl: "https://alpha.example.com/", description: "Company closed." },
    readme
  );
  assert.deepEqual(removed.errors, []);
  assert.equal(removed.summary, "Remove listing: Alpha Labs");
  assert.ok(!removed.readme.includes("Alpha Labs"));

  const missing = buildChange(
    { changeType: "Remove a listing", existingUrl: "https://nope.example.com/", description: "Gone." },
    readme
  );
  assert.ok(missing.errors[0].startsWith("No listing in README.md uses"));
});

test("leaves new category proposals to a maintainer", () => {
  const result = buildChange({ ...add, category: "New category proposal" }, readme);
  assert.ok(result.errors[0].startsWith("New categories need a maintainer"));
  assert.match(previewComment(result), /Needs changes/);
});

test("titles an issue by its change type and keeps titles written by hand", () => {
  const title = (current, fields) => retitle(current, parseIssueForm(issueBody(fields)), buildChange(parseIssueForm(issueBody(fields)), readme));
  const remove = { changeType: "Remove a listing", existingUrl: "https://alpha.example.com/", description: "Closed." };

  assert.equal(title("[Listing]: example.com", add), "Add listing: Beta Works");
  assert.equal(title("[Listing]: ", remove), "Remove listing: Alpha Labs");
  assert.equal(title("Add listing: Alpha Labs", remove), "Remove listing: Alpha Labs");
  assert.equal(title("[Listing]: x", { ...remove, existingUrl: "https://www.gone.example.org/a" }), "Remove listing: gone.example.org");
  assert.equal(title("[Listing]: x", { ...add, changeType: "Update a listing" }), "Update listing: Beta Works");

  assert.equal(title("Add listing: Beta Works", add), null);
  assert.equal(title("Remove listing: Alpha Labs (broken link)", remove), null);
  assert.equal(title("Please add my company", add), null);
  assert.equal(title("[Listing]: x", { changeType: "Add a listing" }), null);
});

test("includes a shareable listing link and star prompt when a listing is added or updated", () => {
  const added = buildChange(parseIssueForm(issueBody(add)), readme);
  const comment = appliedComment(added, {
    siteUrl: "https://tech-in-nepal.sparsh.dev",
    repositoryUrl: "https://github.com/sparshrestha/tech-in-nepal"
  });
  assert.match(comment, /https:\/\/tech-in-nepal\.sparsh\.dev\/\?category=software-companies&q=Beta\+Works/);
  assert.match(comment, /starring \[the repository\]\(https:\/\/github\.com\/sparshrestha\/tech-in-nepal\)/);
  assert.match(comment, /Listed on Tech in Nepal badge\]\(https:\/\/github\.com\/sparshrestha\/tech-in-nepal\/blob\/main\/CONTRIBUTING\.md#badge\)/);

  const removed = buildChange(
    { changeType: "Remove a listing", existingUrl: "https://alpha.example.com/", description: "Closed." },
    readme
  );
  const removedComment = appliedComment(removed, {
    siteUrl: "https://tech-in-nepal.sparsh.dev",
    repositoryUrl: "https://github.com/sparshrestha/tech-in-nepal"
  });
  assert.doesNotMatch(removedComment, /starring/);
  assert.doesNotMatch(removedComment, /\?category=/);
  assert.match(removedComment, /The site redeploys in a few minutes\. Thank you!/);
});
