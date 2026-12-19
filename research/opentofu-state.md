# Separating execution, locking and recovery

A December 10, 2026 comparison considered how to keep infrastructure changes possible during an execution-service outage. December 15–17 follow-up evidence came from [the migration decision](https://github.com/risu729/infra/blob/9897510/docs/adr/0005-move-off-hcp-terraform.md) and [delivery record](https://github.com/risu729/infra/blob/9897510/docs/delivery.md). Operational recovery instructions and infrastructure identifiers stay with the deployment.

## Compare the same workload

The original estimate extrapolated 102 commits and 24 merged infrastructure PRs over three weeks to roughly 180 runs per month. At two runner minutes per run the estimate is 360 minutes. Bot activity, retries, parallel jobs, OS multipliers, storage operations and egress change that estimate. The allowances below are the **December 10 comparison inputs**. Reprice before selecting a service.

| Option | Cost driver and custody |
| --- | --- |
| GitHub Actions, OpenTofu and [R2](https://developers.cloudflare.com/r2/pricing/) | Runner minutes plus object operations and storage. The comparison assumed 2,000 minutes, 10 GB, 1 million Class A and 10 million Class B operations within the respective allowances. Runner and object store are independent. |
| Same runner and storage with Terraform | Similar execution economics. The comparison required application-level state and saved-plan encryption. Storage-side encryption alone does not meet that requirement. |
| [OpenTaco](https://github.com/diggerhq/digger) | Add coordination and PR interaction to CI execution. Account for a coordinator and its availability. |
| [env0](https://www.envzero.com/pricing) | 250 runs, 30 environments and one self-hosted runner in the sampled free plan. 180 runs consumed 72% of that allowance. |
| [Spacelift](https://spacelift.io/pricing) | Two users and one API key in the comparison. No run ceiling was found on the sampled page. Verify applicable limits. |
| [Scalr](https://www.scalr.com/pricing) | With 50 included runs and $0.99 per extra run, 180 runs would cost $128.70 if every preview counts. |
| [Stategraph](https://stategraph.com/pricing) | Hosted allowance of 50 runs with one worker and three users. The self-hosted option trades metering for operations. |
| [Pulumi](https://www.pulumi.com/pricing/) | Individual plan comparison used 500 minutes and 25 secrets. Include the cost of converting and validating the existing configurations. |
| [Atlantis](https://www.runatlantis.io/) or another self-managed coordinator | Keep responsibility for uptime, authentication, execution isolation and storage. |

## Controls for an object backend

A workflow concurrency group queues participating runs. A backend lock coordinates writers including clients outside that workflow. Check both. The [S3 backend](https://opentofu.org/docs/language/settings/backends/s3/) can use a lockfile. Verify [conditional object operations](https://developers.cloudflare.com/r2/api/s3/api/) for the actual backend and tool version. The provider dependency lockfile is a third, unrelated file.

[OpenTofu state and plan encryption](https://opentofu.org/docs/language/state/encryption/) protects stored bytes. It cannot prevent a process holding the decryption material from reading them. Keep a recovery copy of the required keys independent of the protected root. Treat a saved plan, exported state, command output and backups as sensitive. Keep the state bucket, credentials needed to access it and the means to recover those credentials outside the dependency cycle they bootstrap.

### Evidence from the migration

On December 16, 2026, three roots each applied a saved plan with no resource changes to rewrite the state snapshot. The runner disabled the plaintext fallback and decrypted the newly written snapshot, then checked its lineage and serial. Switching CLIs alone had left the write unproven. The rewrite only covered the current generation. Older copies and backups still needed separate protection. See the [migration record](https://github.com/risu729/infra/blob/main/docs/delivery.md) and [delivery decision](https://github.com/risu729/infra/blob/main/docs/adr/0006-opentofu-delivery.md).

### Disposable acceptance experiment

The following is a test plan. It does not claim that a live failure was injected for every case.

1. Pin the CLI and providers. Use a separate prefix with synthetic data. Record the state lineage, serial, addresses, resource IDs and expected outputs. Keep the previous backend readable and prevent simultaneous writes during transfer.
2. Test migration and encryption as separate transitions. Check for a changed provider namespace, a regenerated lockfile or moved addresses before interpreting a plan. Verify the encrypted copy with an independent reader. Confirm the correct lineage and expected serial behavior and compare semantic values after decryption.
3. Hold a lock in one controlled process. Start a second writer against the same key with a bounded timeout. It must fail or wait without changing the object. Verify a different root can proceed independently. Release the first normally and retry.
4. Simulate interrupted execution on disposable state. Check for an active writer, a stale lock, a recovery file and a changed remote resource separately. Reconcile provider readback with the last committed generation before resuming. A failed job does not imply no writes.
5. Try a restore under a new prefix with the original key. Verify missing-key failure and authorized recovery. Compare a fresh plan with expected state before decommissioning an old backend. Do not delete a remote workspace as a substitute for a verified transfer.

## Delivery lessons

A PR preview describes its source tree and observation time. A later refresh can report provider-maintained values even with unchanged configuration. Distinguish observation drift, planned actions and output changes. A matching action count alone cannot identify the intended resources.

One delivery design generates a fresh plan from the merged tree, checks destructive actions against scoped authorization, and applies the same saved plan. Reconcile the resulting state and live API on completion. Treat imports with zero planned remote changes separately from subsequent policy changes. Do not assume every root can safely receive preview credentials. An alternate execution path still needs compatible tool versions, access to the same encrypted state and locking, and the same review requirements.
