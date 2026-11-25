.PHONY: check unit shell-check image smoke

IMAGE ?= persistent-chrome:local

check: unit shell-check

unit:
	node --test tests/*.test.cjs

shell-check:
	bash -n rootfs/usr/local/bin/start-addon rootfs/usr/local/bin/healthcheck
	for script in rootfs/usr/local/bin/cdp-proxy.js rootfs/usr/local/bin/instance-config.js rootfs/usr/local/bin/instance-supervisor.js rootfs/usr/local/bin/chrome-supervisor.js; do node --check "$$script"; done

image:
	docker build --platform linux/amd64 --tag $(IMAGE) .

smoke: image
	node tests/container-smoke.cjs $(IMAGE)
