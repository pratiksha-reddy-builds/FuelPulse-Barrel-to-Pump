"""Ask FuelPulse: retrieval-augmented answers over EIA documents (Week 2)."""

import truststore

# Verify TLS with the OS trust store. TLS-inspecting corporate proxies install their root there;
# Python 3.13's stricter checks reject such roots when loaded from a PEM bundle instead.
truststore.inject_into_ssl()
