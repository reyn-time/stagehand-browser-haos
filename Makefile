.PHONY: check unit shell-check image smoke

IMAGE ?= persistent-chrome:local

check: unit shell-check

unit:
	node --test tests/*.test.cjs

shell-check:
	bash -n rootfs/usr/local/bin/start-addon rootfs/usr/local/bin/healthcheck

image:
	docker build --platform linux/amd64 --tag $(IMAGE) .

smoke: image
	node tests/container-smoke.cjs $(IMAGE)
