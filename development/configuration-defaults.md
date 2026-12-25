# Leaving out default values

Do not set an option to the value that it already has by default. Leave it out unless you need a different value. What remains then shows what differs on purpose.

This applies to anything that takes options, in every repository. Examples are configuration files, command line flags, inputs of GitHub Actions, options of a library and arguments of an OpenTofu resource.

**Check the default in the source** at the version in use. Documentation can describe another version.

Set a value that equals the default only when leaving it out would change the result or make it uncertain, and say why in a comment:

- **It overrides another value.** An extended preset or an earlier rule can set something else, for example when a Renovate `packageRules` entry restores a default that the [shared preset](https://github.com/risu729/renovate-config) changes.
- **The default is not the same everywhere.** It can differ between the versions or platforms that the repository supports, for example between mise versions from `min_version`. You can also raise the minimum in the same change. Some defaults depend on another option or are chosen by a service, which can change them.
- **A missing value is not treated as the default.** Some OpenTofu providers plan an update when a field is left out although the service already has that value.

[Development](./) · [Handbook](../)
