# Allowlisted pattern with the `*` wildcard

Case (g). This suite's config allows `examples/*.md`. A target under that
folder, [allowed](examples/foo.md), must not be reported. A target outside
it, [still broken](not-allowed.md), matches no allow entry and must still
be reported, even though both links sit in the same file.
