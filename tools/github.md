# GitHub settings and API behavior

Observed on a personal account in December 2026, mostly through a GitHub App installation token. For gaps in the OpenTofu provider, see [Checking GitHub provider coverage](github-provider.md).

## Missing fields in a response

An API response can leave a field out instead of refusing the request. A client that reads a missing field as `false` then reports a setting that is not there.

- The merge settings of a repository [need Contents read and write](https://docs.github.com/en/rest/repos/repos#get-a-repository). An App with only read permissions got no `allow_squash_merge`.
- The bypass actors of a ruleset [need write access to the ruleset](https://docs.github.com/en/rest/repos/rules#get-a-repository-ruleset).
- `sha_pinning_required` came back as `false` while Actions was disabled, also right after writing `true`. Declare `false` for such a repository and set it when enabling Actions.

Compare the response of the credential in question with that of the owner before treating a difference as a change.

## Creating a repository

GitHub [lists installation tokens](https://docs.github.com/en/rest/repos/repos#create-a-repository-for-the-authenticated-user) for `POST /user/repos`. Two attempts with one on 2026-12-20 returned HTTP 403. [Someone else reports a 403 too](https://github.com/orgs/community/discussions/209538), with the message `Rate Limit Exceeded` although requests were left. The cause is not known. See [how to create a repository here](../development/starting-a-repository.md#create-and-register-the-repository).

GitHub refuses the secret scanning settings of a private personal repository. Set them after making it public.

## Archived repositories

- GitHub refuses most writes to an archive. The Actions permissions are an exception that the documentation does not mention. Disabling Actions worked without opening the archive.
- Opening an archive wakes Dependabot. After archives were opened for maintenance on 2026-12-24, some had their alerts turned on again. In others, old `dependabot.yml` files and security updates created pull requests, branches and labels within minutes. Disabling Actions beforehand did not prevent this. After opening, check that alerts and security updates are still off, and list what appeared before closing the archive again.
- A public archive has no private vulnerability reporting. The endpoint answers HTTP 422.

## Renaming a repository

Web and Git addresses redirect, until a new repository takes the old name. Leave the old name unused. A `uses:` reference to [an action is not redirected](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository). Expect the same for a reusable workflow. Every caller fails until it changes. Prepare those pull requests before the rename and merge them right after it.

## Rulesets and merging

- A ruleset that requires signed commits also blocks the squash merge of a pull request that contains an unsigned commit, such as one pushed by a workflow or an agent.
- Without a required check on the branch, auto-merge has nothing to wait for. Add the ruleset before enabling auto-merge.

See [required checks](../development/ci/workflows.md#rolling-out-a-required-check) for changing them safely.

## Environments

- A job that names a missing environment creates it without any branch restriction. Create the environment and its branch policy before merging the workflow.
- In one run, the branch policy did not refuse a deployment that a workflow created through the REST API with a commit SHA as the ref. Do not rely on the policy for such deployments.

## App tokens in workflows

`actions/create-github-app-token` v3.5.0 has no input for the Actions variables permission ([issue 231](https://github.com/actions/create-github-app-token/issues/231)). Setting the environment variable that the action would read works. GitHub calls the permission `actions_variables`.

```yaml
- uses: actions/create-github-app-token@<full commit SHA>
  env:
    INPUT_PERMISSION-ACTIONS-VARIABLES: write
```

Recheck this after an update of the action, and move to a declared input when there is one.

## Pinning actions

When a repository requires full commit SHAs, a [workflow lockfile](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles) can satisfy the rule for an action with a version tag. It does not cover reusable workflows in other repositories. Pin those to a full SHA. Check local actions and open pull requests too before turning the rule on.

## Subjects of OIDC tokens

With [immutable subjects](https://docs.github.com/en/actions/reference/security/oidc), the `sub` claim contains the owner and repository IDs. GitHub uses them by default for repositories created after 2026-07-15, and after a rename or transfer. A cloud role that matches the old form of `sub` then stops working. On 2026-12-23, the source code of crates.io and Codecov checked other claims, such as the repository. A publish to npm worked with the new form. Search the workflows for `id-token: write` and check each consumer before switching.

[Tools](./) · [Handbook](../)
