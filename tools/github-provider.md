# Checking GitHub provider coverage

The [repository API coverage issue](https://github.com/risu729/terraform-provider-github/issues/31)
tracks SDK and provider gaps. The [patch index](https://github.com/risu729/terraform-provider-github#upstream-tracking)
links to the regression tests and retirement criteria for each change.
Update the corresponding issue when support changes.

## Native repository workflow defaults

Use one writer per setting. For example, the workflow token defaults and
the policy for allowed actions have separate endpoints. Check explicit
false values as well as fields omitted by default.

```hcl
resource "github_workflow_repository_permissions" "example" {
  repository                       = "example"
  default_workflow_permissions     = "read"
  can_approve_pull_request_reviews = false
}
```

Jobs can request explicit permissions. Test downstream automation,
including whether opening or updating a PR triggers its checks.

## API support beyond the provider

Compare the provider registration table, schema, request construction
and refresh code with the REST or GraphQL contract. A schema entry alone
does not establish that a setting survives an update.

### Limitations in existing resources

See the [field-level review](https://github.com/risu729/terraform-provider-github/issues/31)
for current examples. When the API replaces a full object, compare the
complete response before and after changing a different field.

### Repository endpoints without a matching resource

The [endpoint inventory](https://github.com/risu729/terraform-provider-github/issues/31)
lives with the provider. Verify the credential type, account eligibility
and supported repository states before proposing a new resource.

## App authentication and installation scope

Check the identity used for both reads and writes. An installation may be
able to change a selection without being able to enumerate it. See the
[authentication review](https://github.com/risu729/terraform-provider-github/issues/31).

### Installation token permissions

Read back the exact permission names accepted by GitHub. Compare them
with the inputs declared by the pinned token action. Check effective
access separately from the installation's grants.

### Replacing private keys with OIDC

Check [workload federation eligibility](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/workload-federation-in-github-apps)
before retiring keys. Test permitted and denied identities and all consumers.
Keep credential values outside infrastructure state.

## No equivalent public REST operation identified

Distinguish write-only values from missing endpoints and restricted credentials.
See [the provider review](https://github.com/risu729/terraform-provider-github/issues/31).

## Delivery constraints outside the provider

Check repository creation separately from access to an existing repository.
When archiving, verify reads for each child resource. Recheck the ref and
settings after the transition. Never treat an inaccessible repository as
proof of deletion.

## Rechecking the findings

Record the date, release, source revision, API version and test environment.
Test import and a second plan. On a disposable target with permission,
exercise create, drift correction and removal. Confirm the next plan is
clean and independently read back the values before retiring the old writer.

[GitHub settings and API behavior](github.md) · [Tools](./) · [Handbook](../)
