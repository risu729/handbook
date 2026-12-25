# OpenTofu behavior that is easy to miss

Observed with OpenTofu 1.13.12 in December 2026. For state storage, locking and recovery, see [Separating execution, locking and recovery](../research/opentofu-state.md).

## Pinning the version

Pin the CLI in one place, such as [mise](mise.md). Do not rely on `required_version` in a `.tf` file. Current OpenTofu [no longer takes it as its own constraint](https://opentofu.org/docs/language/settings/), because modules written for Terraform use it for Terraform versions. If you need a constraint in the configuration, the same page describes `compatible_with` and `.tofu` files. Renovate's `terraform` manager also looks the value up in the releases of `hashicorp/terraform`. If you leave the setting out, turn off TFLint's `terraform_required_version` rule and keep the others.

A local module directory needs its own `.terraform.lock.hcl` when a check runs `init` and `validate` in every directory with `.tf` files. Update it together with the lock of the root. Run `init` with `-lockfile=readonly`, so that it fails instead of changing a lock.

## Reading a plan

- `resource_drift` in the JSON plan lists what changed since the last state. `resource_changes` lists what OpenTofu will do. Review them separately.
- An update whose values are all known and equal, and where only the sensitivity marks differ, [writes only the state](https://github.com/opentofu/opentofu/blob/v1.13.12/internal/tofu/node_resource_abstract_instance.go#L2932-L2950). The provider is not called. The text `(sensitive value)` does not show this. Compare the values without printing them.
- `prevent_destroy` disappears together with the block that holds it. It does not protect a resource whose whole declaration is removed.

## Leaving resources out of a plan

`-exclude=ADDRESS` also leaves out everything that depends on the address, [as documented](https://opentofu.org/docs/cli/commands/plan/). The output has only a general warning and does not name them, so a needed change to a dependent can go unnoticed. OpenTofu recommends the flag only for exceptional cases. If a pipeline still uses it to save time:

- Test which resources may refer to the excluded ones.
- Bring them back into the plan when their files or the provider version change.
- Run a complete plan after a failed apply and from time to time. Only that finds a manual change to them.

## Deleting several resources at once

An apply does not stop at the first failed deletion. In a test with a batch of repositories against a mock API and `-parallelism=1`, one delete was refused and all the others still ran. The order was not predictable. Before a batch, decide how to recover when part of it is done. Afterwards, check every target by its ID.

## Code in a plan has the credentials of the plan

A plan is not a read of the configuration. It runs code from the branch with whatever credentials the job has. An `external` data source, a provider that the branch adds, or a changed provider `base_url` can each send a credential away. An approval between plan and apply comes too late for this. Give plans of unreviewed branches read-only credentials, or run only static checks there.

Mark a credential variable as `ephemeral` as well as `sensitive`. OpenTofu then keeps the value out of a saved plan file. It must be supplied again for the apply.

[Tools](./) · [Handbook](../)
