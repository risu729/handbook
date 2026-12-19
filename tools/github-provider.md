# GitHub provider coverage and API gaps

This is a dated source review for personal repositories. It compares
[6.13.0](https://github.com/integrations/terraform-provider-github/releases/tag/v6.13.0),
the latest release at review, with
[upstream main](https://github.com/integrations/terraform-provider-github/tree/e05e14ff94d3bdd3c56a0f7bfa7c0b2b1881ec1f).
An open PR or a field in the schema alone does not prove support.

When upgrading, check both refresh and update code. Verify an import and an
unchanged second plan. Before retiring an external writer, compare the API
readback with the desired values and check that unrelated fields survived.
Keep one writer per setting. Record the version and evidence here.

## Native repository workflow defaults

[PR 2309](https://github.com/integrations/terraform-provider-github/pull/2309)
added
[`github_workflow_repository_permissions`](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/docs/resources/workflow_repository_permissions.md).
It is
[registered in 6.13.0](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/provider.go#L251).
Import by repository name. The
[implementation](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_workflow_repository_permissions.go)
sends both fields, including false, then reads them back. Deleting the resource resets
the settings to read and false. Use this resource as the only writer. The
[repository workflow endpoint](https://docs.github.com/en/rest/actions/permissions#set-default-workflow-permissions-for-a-repository)
accepts a GitHub App installation token with Administration write.

A minimal example for an existing, authorized test repository follows.

```hcl
resource "github_workflow_repository_permissions" "example" {
  repository                       = "example"
  default_workflow_permissions     = "read"
  can_approve_pull_request_reviews = false
}
```

Check both values before import. A default permission change affects jobs
that rely on the default. Test an automation that creates a pull request
and verify downstream CI events separately. For an example, see the
[App migration](https://github.com/risu729/skills/pull/13) and the
[downstream check](https://github.com/risu729/skills/actions/runs/50518301152).

Workflow jobs can still request explicit permissions. Leave Actions enablement and
allowed actions to
[`github_actions_repository_permissions`](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/docs/resources/actions_repository_permissions.md).

## API support beyond the provider

### Limitations in existing resources

[`github_actions_repository_access_level`](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_actions_repository_access_level.go)
manages
[sharing actions and reusable workflows](https://docs.github.com/en/rest/actions/permissions#set-the-level-of-access-for-workflows-outside-of-the-repository)
from private repositories. On a personal account, `none` confines use to the source
repository and `user` allows sharing with the owner's other private repositories. Import
uses the repository name, but refresh only sets `access_level`. A plan to populate the
missing `repository` attribute can still send a PUT, even at `none`. Treat it as a
write. Deleting the resource also sends `none`.
[Issue 1599](https://github.com/integrations/terraform-provider-github/issues/1599)
closed.
[Issue 3379](https://github.com/integrations/terraform-provider-github/issues/3379)
remains open for refresh after the repository disappears.

- **SHA pinning.** `github_actions_repository_permissions` reads `sha_pinning_required`
  but uses `GetOk` when constructing the request in
  [6.13.0](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_actions_repository_permissions.go#L134-L136)
  and
  [main](https://github.com/integrations/terraform-provider-github/blob/e05e14ff94d3bdd3c56a0f7bfa7c0b2b1881ec1f/github/resource_github_actions_repository_permissions.go#L134-L136).
  An explicit false is omitted.
  [Issue 3223](https://github.com/integrations/terraform-provider-github/issues/3223)
  closed, but
  [PR 3682](https://github.com/integrations/terraform-provider-github/pull/3682) changed
  the organization resource. For an approved transition to false, preserve the other
  fields in the
  [repository permissions PUT](https://docs.github.com/en/rest/actions/permissions#set-github-actions-permissions-for-a-repository),
  read them back and verify the next plan. An upstream fix needs a repository test that
  turns pinning on and then off.
- **Rulesets.** GitHub exposes `require_extra_approval_for_unattributed_changes` in pull
  request rules. The
  [ruleset resource](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/docs/resources/repository_ruleset.md)
  lacks this field and the `code_quality` rule. CodeQL scanning is a different rule.
  [Issue 3664](https://github.com/integrations/terraform-provider-github/issues/3664)
  and
  [issue 3768](https://github.com/integrations/terraform-provider-github/issues/3768)
  are open.
  [PR 3715](https://github.com/integrations/terraform-provider-github/pull/3715) closed
  unmerged. Capture fields outside the schema before increasing approval
  counts. Check the full
  [ruleset](https://docs.github.com/en/rest/repos/rules#get-a-repository-ruleset) after
  updates. A trial at zero required approvals preserved the extra field.
  It does not establish behavior for higher counts.
- **Repository security.** Compare GitHub's
  [repository PATCH](https://docs.github.com/en/rest/repos/repos#update-a-repository)
  with the provider's
  [request construction](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_repository.go#L555-L585)
  and
  [refresh](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_repository.go#L1193-L1214).
  Under `security_and_analysis`, the provider handles `advanced_security`,
  `secret_scanning` and `secret_scanning_push_protection` where eligible. It declares
  `code_security`, `secret_scanning_ai_detection` and
  `secret_scanning_non_provider_patterns` without wiring these fields through both
  operations. For `code_security`,
  [issue 3501](https://github.com/integrations/terraform-provider-github/issues/3501)
  and [PR 3527](https://github.com/integrations/terraform-provider-github/pull/3527) are
  open. [PR 3431](https://github.com/integrations/terraform-provider-github/pull/3431)
  closed unmerged. The PATCH schema also includes delegated bypass and alert dismissal
  options absent from this resource. Check availability by account, repository and
  entitlement before changing any of these. Do not infer a disabled setting from a field
  omitted by GitHub.

### Repository endpoints without a matching resource

These settings have repository PUT or PATCH operations in the
[GitHub.com REST schema](https://github.com/github/rest-api-description/blob/d8b85842374ccd9fcb57bcaddae461ed98274794/descriptions/api.github.com/api.github.com.json).
The review found no matching provider resource in the pin or the upstream
revision above. The links identify the API and the most relevant upstream
work. Where no ticket is listed, searches of issue and PR titles and API
paths found no direct proposal. Recheck before filing one.

For each setting, document the current writer. The presence of
an endpoint does not establish that an account has the feature or that
a given App can use it. Check visibility, entitlement, authentication
and existing values before proposing a change. Preserve unrelated settings
and verify the result. Avoid applying a blanket default to unused products.

#### Actions and automation

- [Cache retention](https://docs.github.com/en/rest/actions/cache#set-github-actions-cache-retention-limit-for-a-repository)
  and
  [cache storage](https://docs.github.com/en/rest/actions/cache#set-github-actions-cache-storage-limit-for-a-repository)
  control eviction.
  [Issue 3259](https://github.com/integrations/terraform-provider-github/issues/3259) is
  open for storage size. Check costs before increasing limits.
- [Artifact and log retention](https://docs.github.com/en/rest/actions/permissions#set-artifact-and-log-retention-settings-for-a-repository)
  can affect checks and commit statuses from other integrations too.
  [Issue 3599](https://github.com/integrations/terraform-provider-github/issues/3599)
  and [PR 3600](https://github.com/integrations/terraform-provider-github/pull/3600) are
  open.
- [Contributor approval](https://docs.github.com/en/rest/actions/permissions#set-fork-pr-contributor-approval-permissions-for-a-repository)
  for runs from public forks is separate from permission to approve PR reviews.
  [Issue 2108](https://github.com/integrations/terraform-provider-github/issues/2108) is
  open. [PR 3726](https://github.com/integrations/terraform-provider-github/pull/3726)
  closed without merging.
  [Private fork workflows](https://docs.github.com/en/rest/actions/permissions#set-private-repo-fork-pr-workflow-settings-for-a-repository)
  have separate controls for running workflows, sending write tokens and exposing
  secrets.
- [Actions policies](https://docs.github.com/en/rest/actions/policies#update-a-repository-actions-policy)
  can target workflows independently of the allowed actions list.
  [Issue 3683](https://github.com/integrations/terraform-provider-github/issues/3683) is
  open.
- [Agent secrets](https://docs.github.com/en/rest/agents/secrets#create-or-update-a-repository-secret)
  and
  [agent variables](https://docs.github.com/en/rest/agents/variables#update-a-repository-variable)
  use separate endpoints from Actions and Dependabot. Inventory consumers first.
  Existing secret values cannot be read back.
- [Check suite preferences](https://docs.github.com/en/rest/checks/suites#update-repository-preferences-for-check-suites)
  configure automatic suite creation per App. Required status checks in rulesets have a
  different purpose.

#### Security, review and releases

- [Code quality setup](https://docs.github.com/en/rest/code-quality/code-quality#update-a-code-quality-setup-configuration)
  controls analysis on eligible repositories.
  [Issue 2877](https://github.com/integrations/terraform-provider-github/issues/2877) is
  open. [PR 3716](https://github.com/integrations/terraform-provider-github/pull/3716)
  closed without merging.
- [Code scanning default setup](https://docs.github.com/en/rest/code-scanning/code-scanning#update-a-code-scanning-default-setup-configuration)
  needs coordination with existing CodeQL workflows.
  [Issue 3780](https://github.com/integrations/terraform-provider-github/issues/3780)
  and [PR 3315](https://github.com/integrations/terraform-provider-github/pull/3315) are
  open.
  [AI Scan](https://docs.github.com/en/rest/code-scanning/code-scanning#update-ai-scan-enablement-for-a-repository)
  has its own enablement switch.
- [Copilot review settings](https://docs.github.com/en/rest/copilot/copilot-code-review#update-copilot-code-review-settings-for-a-repository)
  tune review effort. They do not enable review.
  [Issue 3475](https://github.com/integrations/terraform-provider-github/issues/3475) is
  open. The merged
  [PR 2965](https://github.com/integrations/terraform-provider-github/pull/2965) covers
  rulesets.
- [Dependabot runner selection](https://docs.github.com/en/rest/dependabot/runner-settings#set-repository-dependabot-runner-settings)
  supports labeled runners only on private or internal repositories with Actions
  enabled.
  [Issue 2711](https://github.com/integrations/terraform-provider-github/issues/2711) is
  open.
- [Immutable releases](https://docs.github.com/en/rest/repos/repos#enable-immutable-releases)
  affect publishing and recovery. Review the release process first.
  [Issue 2746](https://github.com/integrations/terraform-provider-github/issues/2746) is
  open. [PR 3701](https://github.com/integrations/terraform-provider-github/pull/3701)
  closed without merging.
- [Interaction limits](https://docs.github.com/en/rest/interactions/repos#set-interaction-restrictions-for-a-repository)
  are temporary and can conflict with an account restriction. The
  [open PR cap](https://docs.github.com/en/rest/interactions/repos#update-pull-request-creation-cap-for-a-repository)
  and
  [bypass list](https://docs.github.com/en/rest/interactions/repos#add-users-to-the-pull-request-creation-cap-bypass-list-for-a-repository)
  are separate controls.
  [Issue 3774](https://github.com/integrations/terraform-provider-github/issues/3774) is
  open for PR limits.
- [Private vulnerability reporting](https://docs.github.com/en/rest/repos/repos#enable-private-vulnerability-reporting-for-a-repository)
  lets researchers privately report issues in public repositories.
  [Issue 2399](https://github.com/integrations/terraform-provider-github/issues/2399)
  and [PR 2969](https://github.com/integrations/terraform-provider-github/pull/2969) are
  open.
- [Custom secret scanning patterns](https://docs.github.com/en/rest/secret-scanning/custom-patterns#update-a-repository-custom-pattern)
  require a separate pattern inventory where supported. Track the broader
  [issue 2043](https://github.com/integrations/terraform-provider-github/issues/2043).
  Keep test secrets and private patterns out of Git.

## App authentication and installation scope

Distinguish three operations:

1. The installation token can list its own repositories using
   [GET /installation/repositories](https://docs.github.com/en/rest/apps/installations#list-repositories-accessible-to-the-app-installation).
   Listing repositories does not change installation access.
2. GitHub now accepts installation tokens for
   [adding](https://docs.github.com/en/rest/apps/installations#add-a-repository-to-an-app-installation)
   and
   [removing](https://docs.github.com/en/rest/apps/installations#remove-a-repository-from-an-app-installation)
   an individual repository with the additional GitHub App installation repository
   access write permission. This is separate from Administration. The caller still needs
   access to the target repository. This does not let the App grant itself access to a
   repository outside its scope.
3. Both provider resources,
   [plural](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_app_installation_repositories.go#L172)
   and
   [singular](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_app_installation_repository.go#L84),
   refresh through `Apps.ListUserRepos`. The
   [user endpoint](https://docs.github.com/en/rest/apps/installations#list-repositories-accessible-to-the-user-access-token)
   lists only GitHub App **user** access tokens among fine-grained tokens. Granting
   write permission alone cannot make this refresh work. Track
   [issue 3709](https://github.com/integrations/terraform-provider-github/issues/3709)
   and
   [issue 3531](https://github.com/integrations/terraform-provider-github/issues/3531),
   both open. An all-repositories installation also has no individual selection to
   reconcile. See
   [issue 2786](https://github.com/integrations/terraform-provider-github/issues/2786).

Keep selection changes in the owner's installation settings until both the
API and the provider support the intended identity and scope.

### Installation token permissions

[Issue 231](https://github.com/actions/create-github-app-token/issues/231)
remains open. The
[v3.5.0 action](https://github.com/actions/create-github-app-token/blob/v3.5.0/action.yml)
declares `permission-environments` but omits `permission-variables`. Its
[parser](https://github.com/actions/create-github-app-token/blob/v3.5.0/lib/get-permissions-from-inputs.js)
forwards `INPUT_PERMISSION-VARIABLES: write` as `variables`. However,
[the production run](https://github.com/risu729/infra/actions/runs/50518647743/job/155878850877)
after [PR 454](https://github.com/risu729/infra/pull/454) failed before
OpenTofu ran. GitHub rejected the requested permission set with HTTP 422.
That result does not identify which grant caused the rejection.

[PR 455](https://github.com/risu729/infra/pull/455) identified the permission
key returned by the installation. The
[successful production run](https://github.com/risu729/infra/actions/runs/50519468938/job/155881405186)
used `INPUT_PERMISSION-ACTIONS-VARIABLES: write` for `actions_variables`
and successfully imported Actions variables. This is version-specific.
Recheck the parser after upgrades and switch to a declared input when available.

Specifying [owner](https://github.com/actions/create-github-app-token/blob/v3.5.0/README.md#owner)
without a repository selection can cover the whole installation. Keep the scope
and permission list intentional. A newly installed repository may become
reachable before its settings enter infrastructure management.

### Replacing private keys with OIDC

GitHub's
[workload federation preview](https://docs.github.com/en/enterprise-cloud@latest/actions/how-tos/secure-your-work/security-harden-deployments/workload-federation-in-github-apps)
requires a private App owned by an organization on any plan. An action
upgrade alone cannot make a personally owned App eligible. Test each
consumer's release PR, tag, downstream check and sync behavior separately.
Per-user sign-in outside Actions is a different flow.

Revisit if GitHub admits personal Apps or an approved organization move makes the Apps
and their target repositories eligible. A private App can only be installed on its
owner's account. Restrict each policy to a repository, workflow file, branch and
required events. Grant `id-token: write` only to the trusted jobs. With
[v3.5.0](https://github.com/actions/create-github-app-token/releases/tag/v3.5.0) use
`client-id` and omit `private-key`. Direct REST callers must use a supported endpoint
and include the client ID in the query. Verify successful and denied cases and all
consumers before retiring a key with owner approval.

## No equivalent public REST operation identified

- Edit or delete an existing personal GitHub App registration in
  [developer settings](https://github.com/settings/apps). The
  [Apps API](https://docs.github.com/en/rest/apps/apps) supports installation and
  manifest operations. These cannot reconcile an existing registration's
  permissions, name and event selections. Track
  [request 509](https://github.com/integrations/terraform-provider-github/issues/509)
  (open).
- A repository GET may return `secret_scanning_validity_checks`. The
  [REST description](https://github.com/github/rest-api-description/blob/d8b85842374ccd9fcb57bcaddae461ed98274794/descriptions/api.github.com/api.github.com.json)
  does not list it in the repository PATCH body. Check the repository's
  security UI where available. Enterprise policy resources cannot configure
  a personal account.
- GitHub exposes Actions secret names and metadata, never the existing values through
  the [secrets API](https://docs.github.com/en/rest/actions/secrets). Import cannot
  verify value equality or recover a lost secret. The
  [secret resource](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/docs/resources/actions_secret.md)
  supports writes, but a sensitive plaintext input can enter state. Encrypted R2 state
  still exposes the value to readers with decryption access. Inventory
  consumers and rotation ownership separately from values. Prefer
  [short-lived federation](https://docs.github.com/en/actions/concepts/security/openid-connect)
  where the destination supports it. A separate secret manager adds a new authentication
  dependency and is not required to import repository settings.

## Delivery constraints outside the provider

[Repository creation](https://docs.github.com/en/rest/repos/repos#create-a-repository-for-the-authenticated-user)
and [fork creation](https://docs.github.com/en/rest/repos/forks#create-a-fork)
list installation tokens among supported credentials. Test personal
repository creation separately before depending on it. An all-repositories
installation determines scope but does not establish creation support.

An archive transition affects the parent and children differently.
Retain the repository resource when archiving. Verify archived status and
leave existing child settings alone. The provider
[skips ordinary updates](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_repository.go#L923-L928)
while a repository stays archived. Check each managed child before
archiving. For example, the
[vulnerability alerts resource](https://github.com/integrations/terraform-provider-github/blob/v6.13.0/github/resource_github_repository_vulnerability_alerts.go#L106-L115)
can fail refresh when disabled alerts return 404 and the repository is
archived. Absence from a token's response does not establish archival
or deletion.

## Rechecking the findings

Record the release tag, provider commit and REST schema revision. Search the
provider registration table and the resource implementation for each field.
Compare refresh, creation, update and deletion independently. Record omitted,
false and absent values separately. Recheck linked issue statuses before
acting on this 2026-12-19 UTC snapshot. The release tag was checked again on
2026-12-20 JST. No infrastructure change was performed for this review.

[Private tracking](https://github.com/risu729/infra/issues/100)
