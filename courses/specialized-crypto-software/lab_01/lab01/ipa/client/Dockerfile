FROM almalinux:9
RUN dnf -y install systemd ipa-client sssd-tools openssl hostname \
        && dnf clean all
ENV container=docker
STOPSIGNAL SIGRTMIN+3
CMD ["/usr/sbin/init"]
