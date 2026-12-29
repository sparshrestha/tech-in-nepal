import test from "node:test";
import assert from "node:assert/strict";
import {
  collectIssueContributors,
  mergeContributors,
  renderContributorsSvg
} from "../scripts/contributors.mjs";

test("credits commit authors and requesters once each, without bots", () => {
  const people = mergeContributors(
    [
      { id: 1, login: "owner", type: "User", contributions: 50 },
      { id: 2, login: "helper", type: "User", contributions: 1 },
      { id: 41898282, login: "github-actions[bot]", type: "Bot", contributions: 9 }
    ],
    `Add listing: One

Closes #1

Co-authored-by: requester <3+requester@users.noreply.github.com>

Add listing: Two

Co-authored-by: requester <3+requester@users.noreply.github.com>
Co-authored-by: helper <2+helper@users.noreply.github.com>
Co-authored-by: Some Tool <noreply@example.com>
Co-authored-by: github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>`
  );

  assert.deepEqual(people, [
    { id: 1, login: "owner" },
    { id: 2, login: "helper" },
    { id: 3, login: "requester" }
  ]);
});

test("credits human issue authors and commenters while excluding bots and rejected issues", () => {
  const issueUsers = collectIssueContributors(
    [
      {
        url: "https://api.github.com/repos/x/y/issues/1",
        state: "closed",
        state_reason: "completed",
        user: { id: 10, login: "opener", type: "User" }
      },
      {
        url: "https://api.github.com/repos/x/y/issues/2",
        state: "closed",
        state_reason: "not_planned",
        user: { id: 11, login: "spammer", type: "User" }
      },
      {
        url: "https://api.github.com/repos/x/y/issues/3",
        state: "closed",
        state_reason: "completed",
        pull_request: {},
        user: { id: 12, login: "pr-bot", type: "Bot" }
      }
    ],
    [
      {
        issue_url: "https://api.github.com/repos/x/y/issues/1",
        user: { id: 13, login: "commenter", type: "User" }
      },
      {
        issue_url: "https://api.github.com/repos/x/y/issues/2",
        user: { id: 14, login: "rejected-commenter", type: "User" }
      },
      {
        issue_url: "https://api.github.com/repos/x/y/issues/1",
        user: { id: 41898282, login: "github-actions[bot]", type: "Bot" }
      }
    ]
  );

  const people = mergeContributors([{ id: 1, login: "owner", type: "User", contributions: 5 }], "", issueUsers);
  assert.deepEqual(people, [
    { id: 1, login: "owner" },
    { id: 13, login: "commenter" },
    { id: 10, login: "opener" }
  ]);
});

test("draws every contributor, with an initial when the avatar is missing", () => {
  const people = Array.from({ length: 13 }, (_, index) => ({
    id: index,
    login: `user${index}`,
    avatar: index === 0 ? null : "data:image/png;base64,AAAA"
  }));
  const svg = renderContributorsSvg(people);

  assert.equal(svg.match(/<title>/g).length, 13);
  assert.equal(svg.match(/<image /g).length, 12);
  assert.match(svg, /<title>user0<\/title>.*>U<\/text>/);
  assert.match(svg, /width="782" height="122"/);
});
