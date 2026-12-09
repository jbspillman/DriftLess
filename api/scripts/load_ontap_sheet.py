"""Load ConfigSettings transcribed from docs/NetApp_ONTAP_Configs.xlsx (ONTAP sheet).

Idempotent: skips any (product_id, key) that already exists.

Run with: ../.venv/Scripts/python.exe scripts/load_ontap_sheet.py
"""

from app.core.db import SessionLocal
from app.models.catalog import Product
from app.models.config_setting import ConfigSetting
from app.models.placeholder_doc import PlaceholderDoc

ADMIN = ["admin"]
DATA = ["data"]

SETTINGS = [
    # cluster.options
    dict(key="cluster.options.auto_giveback", display_name="Storage Failover Auto-Giveback",
         description="Whether storage failover auto-giveback is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="storage failover modify -node * -auto-giveback {value}"),
    dict(key="cluster.options.peer_unauthenticated_access_permitted", display_name="Cluster Peer Unauthenticated Access",
         description="Whether unauthenticated cluster peer access is permitted.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="cluster peer policy modify -is-unauthenticated-access-permitted {value}"),

    # export-policy.access-cache (deduped from 6 identical rows, split per flag)
    dict(key="export-policy.access-cache.ttl_positive", display_name="Export-Policy Access-Cache TTL Positive",
         description="Positive TTL for the export-policy access-cache.", data_type="int",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver export-policy access-cache config modify -vserver {data_namespace_ontap_name} -ttl-positive {value}"),
    dict(key="export-policy.access-cache.ttl_negative", display_name="Export-Policy Access-Cache TTL Negative",
         description="Negative TTL for the export-policy access-cache.", data_type="int",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver export-policy access-cache config modify -vserver {data_namespace_ontap_name} -ttl-negative {value}"),
    dict(key="export-policy.access-cache.ttl_failure", display_name="Export-Policy Access-Cache TTL Failure",
         description="Failure TTL for the export-policy access-cache.", data_type="string",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver export-policy access-cache config modify -vserver {data_namespace_ontap_name} -ttl-failure {value}"),
    dict(key="export-policy.access-cache.harvest_timeout", display_name="Export-Policy Access-Cache Harvest Timeout",
         description="Harvest timeout for the export-policy access-cache.", data_type="int",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver export-policy access-cache config modify -vserver {data_namespace_ontap_name} -harvest-timeout {value}"),

    # namespace.protocols-allowed
    dict(key="namespace.protocols_allowed", display_name="Allowed Protocols (Data Vserver)",
         description=("Comma-separated list of allowed protocols. Default standard is nfs,cifs; "
                      "the Vault use case overrides this to nfs,cifs,ndmp - model that override as a "
                      "ConfigValue scoped to UseCase=Vault on this same setting, not a separate setting."),
         data_type="string", resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver modify -vserver {data_namespace_ontap_name} -allowed-protocols {value}"),

    # network.interface.*
    dict(key="network.interface.data_protocols", display_name="LIF Data Protocols",
         description="Data protocol(s) bound to a specific logical interface (LIF).", data_type="string",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="network interface modify -vserver {data_namespace_ontap_name} -lif {lif_name} -data-protocol {value}"),

    # protocols.nfs
    dict(key="protocols.nfs.extended_groups_limit", display_name="NFS Extended Groups Limit",
         description="AUTH_SYS and RPCSEC_GSS auxiliary groups limit.", data_type="int",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -extended-groups-limit {value}"),
    dict(key="protocols.nfs.auth_sys_extended_groups", display_name="NFS AUTH_SYS Extended Groups",
         description="Whether AUTH_SYS extended groups is enabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -auth-sys-extended-groups {value}"),
    dict(key="protocols.nfs.ntacl_display_permissive_perms", display_name="NFS Display Maximum NT ACL Permissions",
         description="Whether maximum NT ACL permissions are displayed to the NFS client.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -ntacl-display-permissive-perms {value}"),
    dict(key="protocols.nfs.rootonly", display_name="NFS Rootonly",
         description="Whether nfs-rootonly is enabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -nfs-rootonly {value}"),
    dict(key="protocols.nfs.mount_rootonly", display_name="NFS Mount-Rootonly",
         description="Whether mount-rootonly is enabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -mount-rootonly {value}"),
    dict(key="protocols.nfs.default_win_user", display_name="NFS Default Windows User",
         description="Default Windows user mapped for NFS clients.", data_type="string",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -default-win-user {value}"),
    dict(key="protocols.nfs.kerberos_realm", display_name="NFS Kerberos Realm",
         description="AD/Kerberos realm used for NFS Kerberos auth.", data_type="string",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs kerberos realm create -vserver {data_namespace_ontap_name} -realm {value}"),
    dict(key="protocols.nfs.permitted_enc_types", display_name="NFS Permitted Encryption Types",
         description="Permitted Kerberos encryption types for NFS.", data_type="string",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -permitted-enc-types {value}"),

    # protocols.nfs.v3
    dict(key="protocols.nfs.v3.64bit_identifiers", display_name="NFSv3 64-bit FSIDs/File IDs",
         description="Whether NFSv3 uses 64-bit FSIDs and file IDs.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -v3-64bit-identifiers {value}"),

    # protocols.nfs.v4
    dict(key="protocols.nfs.v4.id_domain", display_name="NFSv4.0 ID Domain",
         description="NFSv4.0 ID mapping domain (the AD domain name).", data_type="string",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -v4-id-domain {value}"),
    dict(key="protocols.nfs.v4.numeric_ids", display_name="NFSv4.0 Numeric IDs",
         description="Whether NFSv4.0 numeric IDs is enabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -v4-numeric-ids {value}"),
    dict(key="protocols.nfs.v4_0.enabled", display_name="NFSv4.0 State",
         description="Whether NFSv4.0 is enabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -v4.0 {value}"),
    dict(key="protocols.nfs.v4.64bit_identifiers", display_name="NFSv4.x 64-bit FSIDs/File IDs",
         description="Whether NFSv4.x uses 64-bit FSIDs and file IDs.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -v4-64bit-identifiers {value}"),
    dict(key="protocols.nfs.v4_1.pnfs_enabled", display_name="NFSv4.1 pNFS",
         description="Whether NFSv4.1 pNFS is enabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -v4.1-pnfs {value}"),
    dict(key="protocols.nfs.v4_1.enabled", display_name="NFSv4.1 State",
         description="Whether NFSv4.1 is enabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver nfs modify -vserver {data_namespace_ontap_name} -v4.1 {value}"),

    # protocols.smb
    dict(key="protocols.smb.default_unix_user", display_name="SMB Default Unix User",
         description="Default unix-user for CIFS options (should be pcuser for all data SVMs).", data_type="string",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs options modify -vserver {data_namespace_ontap_name} -default-unix-user {value}"),
    dict(key="protocols.smb.advertise_dfs_enabled", display_name="SMB Advertise DFS Shares",
         description="Whether advertisement of DFS shares is enabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs options modify -vserver {data_namespace_ontap_name} -is-advertise-dfs-enabled {value}"),
    dict(key="protocols.smb.unix_nt_acl_enabled", display_name="SMB Unix NT ACL Enabled",
         description="Whether is-unix-nt-acl-enabled is set.", data_type="bool",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs options modify -is-unix-nt-acl-enabled {value} -vserver {data_namespace_ontap_name}"),
    dict(key="protocols.smb.read_grants_exec", display_name="SMB Read Grants Exec",
         description="Whether read-grants-exec is enabled/disabled.", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs options modify -vserver {data_namespace_ontap_name} -read-grants-exec {value}"),
    dict(key="protocols.smb.restrict_anonymous", display_name="SMB Restrict Anonymous",
         description="CIFS restrict-anonymous setting (e.g. no-access).", data_type="enum",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs options modify -vserver {data_namespace_ontap_name} -restrict-anonymous {value}"),
    dict(key="protocols.smb.max_credits", display_name="SMB Max Credits",
         description="SMB2+ max-credits value.", data_type="int",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs options modify -vserver {data_namespace_ontap_name} -max-credits {value}"),
    dict(key="protocols.smb.dc_connection.smb1_enabled", display_name="SMB1 for DC Connections",
         description="Whether SMB1 is enabled for domain controller connections.", data_type="bool",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs security modify -vserver {data_namespace_ontap_name} -smb1-enabled-for-dc-connections {value}"),
    dict(key="protocols.smb.dc_connection.smb2_enabled", display_name="SMB2 for DC Connections",
         description="Whether SMB2 is enabled for domain controller connections.", data_type="bool",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs security modify -vserver {data_namespace_ontap_name} -smb2-enabled-for-dc-connection {value}"),
    dict(key="protocols.smb.domain_password_schedule_enabled", display_name="SMB Domain Password Schedule Enabled",
         description="Whether the CIFS domain password change schedule is enabled.", data_type="bool",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs domain password schedule modify {data_namespace_ontap_name} -is-schedule-enabled {value}"),
    dict(key="protocols.smb.aes_encryption_enabled", display_name="SMB AES Encryption Enabled",
         description="Whether is-aes-encryption-enabled is set for CIFS security.", data_type="bool",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver cifs security modify -vserver {data_namespace_ontap_name} -is-aes-encryption-enabled {value}"),

    # security.audit
    dict(key="security.audit.cluster_log_forwarding_destination", display_name="Cluster Log Forwarding Destination (Syslog)",
         description="Syslog host that cluster log forwarding sends to.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="cluster log-forwarding create -destination {value} -port 514 -protocol tcp-encrypted -verify-server false -facility user"),
    dict(key="security.audit.event_log_forwarding_destination", display_name="Event Log Forwarding Destination (Syslog EMS)",
         description="Syslog host that EMS event notifications forward to.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="event notification destination create -name syslog-ems -rsyslog {value} -syslog-port 514 -protocol udp-unencrypted"),
    dict(key="security.audit.cliget_logging_enabled", display_name="Audit Logging: CLI GET",
         description="Whether audit logging of CLI GET requests is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security audit modify -cliget {value}"),
    dict(key="security.audit.httpget_logging_enabled", display_name="Audit Logging: HTTP GET",
         description="Whether audit logging of HTTP GET requests is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security audit modify -httpget {value}"),
    dict(key="security.audit.ontapiget_logging_enabled", display_name="Audit Logging: ONTAPI GET",
         description="Whether audit logging of ONTAPI GET requests is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security audit modify -ontapiget {value}"),
    dict(key="security.audit.snmpget_logging_enabled", display_name="Audit Logging: SNMP GET",
         description="Whether audit logging of SNMP GET requests is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security audit modify -snmpget {value}"),

    # security.crypto (split compound commands)
    dict(key="security.crypto.ssh.key_exchange_algorithms", display_name="SSH Key Exchange Algorithms",
         description="Cluster-wide SSH key-exchange algorithm list.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security ssh modify -vserver * -key-exchange-algorithms {value}"),
    dict(key="security.crypto.ssh.mac_algorithms", display_name="SSH MAC Algorithms",
         description="Cluster-wide SSH MAC algorithm list.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security ssh modify -vserver * -mac-algorithms {value}"),
    dict(key="security.crypto.ssh.ciphers", display_name="SSH Ciphers",
         description="Cluster-wide SSH cipher list.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security ssh modify -vserver * -ciphers {value}"),
    dict(key="security.crypto.ssh.host_key_algorithms", display_name="SSH Host Key Algorithms",
         description="Cluster-wide SSH host-key algorithm list.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security ssh modify -vserver * -host-key-algorithms {value}"),
    dict(key="security.crypto.ssl.server_enabled", display_name="SSL Server Enabled",
         description="Cluster-wide SSL server-enabled setting.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security ssl modify -vserver * -server-enabled {value}"),
    dict(key="security.crypto.tls.fips_enabled", display_name="TLS FIPS Enabled",
         description="Whether the SSL interface is FIPS-enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security config modify -interface SSL -is-fips-enabled {value}"),
    dict(key="security.crypto.tls.supported_protocols", display_name="TLS Supported Protocols",
         description="Supported TLS protocol versions on the SSL interface.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security config modify -interface SSL -supported-protocols {value}"),
    dict(key="security.crypto.tls.supported_cipher_suites", display_name="TLS Supported Cipher Suites",
         description="Supported TLS cipher suites on the SSL interface.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security config modify -interface SSL -supported-cipher-suites {value}"),

    # security.rbac
    dict(key="security.rbac.account_expiry_time", display_name="Account Expires In (Days)",
         description="Account expiry time for local users.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -account-expiry-time {value}"),
    dict(key="security.rbac.console_autologout_timeout", display_name="Console Autologout Timeout (Minutes)",
         description="System timeout (console autologout) in minutes.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system timeout modify -timeout {value}"),
    dict(key="security.rbac.require_initial_passwd_update", display_name="Require Initial Password Update",
         description=("Whether local users must change their password on first login. Source sheet had "
                      "two conflicting rows for this (one wanted disabled, one wanted enabled) - "
                      "confirmed with Engineering: disabled is correct."),
         data_type="enum", resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -vserver * -role * -require-initial-passwd-update {value}"),
    dict(key="security.rbac.delay_after_failed_login", display_name="Delay After Failed Login (Seconds)",
         description="Delay after each failed login attempt.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -delay-after-failed-login {value}"),
    dict(key="security.rbac.password_change_delay", display_name="Delay Between Password Changes (Days)",
         description="Minimum delay between password changes.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -change-delay {value}"),
    dict(key="security.rbac.password_expiry_warn_days", display_name="Password Expiry Warning (Days Prior)",
         description="Days prior to password expiry that a warning is displayed.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -passwd-expiry-warn-time {value}"),
    dict(key="security.rbac.lockout_duration", display_name="Lockout Duration",
         description="Account lockout duration after exceeding max failed logins.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -lockout-duration {value}"),
    dict(key="security.rbac.max_failed_login_attempts", display_name="Max Failed Login Attempts",
         description="Maximum failed login attempts before lockout.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -max-failed-login-attempts {value}"),
    dict(key="security.rbac.account_inactive_limit", display_name="Max Inactivity Before Account Expiration (Days)",
         description="Maximum duration of inactivity before account expiration.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -account-inactive-limit {value}"),
    dict(key="security.rbac.password_min_length", display_name="Minimum Password Length",
         description="Minimum password length for local users.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -passwd-minlength {value}"),
    dict(key="security.rbac.password_min_digits", display_name="Minimum Password Digits",
         description="Minimum number of digits required in the password.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -passwd-min-digits {value}"),
    dict(key="security.rbac.password_min_lowercase_chars", display_name="Minimum Password Lowercase Characters",
         description="Minimum number of lowercase alphabetic characters required.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -passwd-min-lowercase-chars {value}"),
    dict(key="security.rbac.password_min_uppercase_chars", display_name="Minimum Password Uppercase Characters",
         description="Minimum number of uppercase alphabetic characters required.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -passwd-min-uppercase-chars {value}"),
    dict(key="security.rbac.username_min_length", display_name="Minimum Username Length",
         description="Minimum username length for local users.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -username-minlength {value}"),
    dict(key="security.rbac.password_alphanumeric_required", display_name="Password Must Contain Alphanumeric",
         description="Whether passwords must be alphanumeric.", data_type="enum",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -passwd-alphanum {value}"),
    dict(key="security.rbac.password_min_special_chars", display_name="Minimum Password Special Characters",
         description="Minimum number of special characters required in the password.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -passwd-min-special-chars {value}"),
    dict(key="security.rbac.password_disallowed_reuse_count", display_name="Password Reuse History Count",
         description="Number of previous passwords remembered and disallowed for reuse.", data_type="int",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security login role config modify -role * -disallowed-reuse {value}"),

    # services.dialhome
    dict(key="services.dialhome.autosupport_enabled", display_name="Autosupport Enabled",
         description="Whether AutoSupport is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system node autosupport modify -node * -enabled {value}"),

    # services.ldap.client
    dict(key="services.ldap.client.query_timeout", display_name="LDAP Client Query Timeout",
         description="Query timeout (seconds) for a named LDAP client configuration.", data_type="int",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver services ldap client create -client-config {ldap_client_config_name} -query-timeout {value}"),

    # services.name-service.cache-netgroups
    dict(key="services.name_service.cache_netgroups.enabled", display_name="Netgroup Cache Enabled",
         description="Whether the netgroup cache is enabled.", data_type="bool",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver services name-service cache netgroups settings modify -vserver {data_namespace_ontap_name} -is-enabled {value}"),
    dict(key="services.name_service.cache_netgroups.negative_cache_enabled", display_name="Netgroup Negative Cache Enabled",
         description="Whether the netgroup negative cache is enabled.", data_type="bool",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver services name-service cache netgroups settings modify -vserver {data_namespace_ontap_name} -is-negative-cache-enabled {value}"),
    dict(key="services.name_service.cache_netgroups.ttl_members", display_name="Netgroup Cache TTL for Members",
         description="TTL for netgroup members in the netgroup cache.", data_type="string",
         resource_level="namespace", applicable_namespace_types=DATA,
         cli_set_template="vserver services name-service cache netgroups settings modify -vserver {data_namespace_ontap_name} -ttl-members {value}"),

    # services.name-service.dns
    dict(key="services.name_service.dns.servers", display_name="DNS Servers",
         description="DNS server IP address list.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services name-service dns create -vserver * -name-servers {value}"),
    dict(key="services.name_service.dns.suffixes", display_name="DNS Suffixes",
         description="DNS search suffix/domain list.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services name-service dns create -vserver * -domains {value}"),

    # services.name-service.ns-switch (one setting per database, "sources" deferred to ConfigValue)
    dict(key="services.name_service.ns_switch.group", display_name="NS-Switch: group",
         description="Name service sources for the 'group' database.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services name-service ns-switch modify -vserver * -database group -sources {value}"),
    dict(key="services.name_service.ns_switch.hosts", display_name="NS-Switch: hosts",
         description="Name service sources for the 'hosts' database.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services name-service ns-switch modify -vserver * -database hosts -sources {value}"),
    dict(key="services.name_service.ns_switch.namemap", display_name="NS-Switch: namemap",
         description="Name service sources for the 'namemap' database.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services name-service ns-switch modify -vserver * -database namemap -sources {value}"),
    dict(key="services.name_service.ns_switch.netgroup", display_name="NS-Switch: netgroup",
         description="Name service sources for the 'netgroup' database.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services name-service ns-switch modify -vserver * -database netgroup -sources {value}"),
    dict(key="services.name_service.ns_switch.passwd", display_name="NS-Switch: passwd",
         description="Name service sources for the 'passwd' database.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services name-service ns-switch modify -vserver * -database passwd -sources {value}"),

    # services.rsh / telnet
    dict(key="services.rsh.enabled", display_name="RSH Service Enabled",
         description="Whether the RSH protocol service is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security protocol modify -application rsh -enabled {value}"),
    dict(key="services.telnet.enabled", display_name="Telnet Service Enabled",
         description="Cluster-wide telnet service enabled setting.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="security protocol modify -application telnet -enabled {value}"),

    # services.snmp
    dict(key="services.snmp.community_string", display_name="SNMP Community String",
         description="Read-only SNMP community string.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system snmp community add ro {value}"),
    dict(key="services.snmp.contact_email", display_name="SNMP Contact Email",
         description="SNMP contact email address.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system snmp contact {value}"),
    dict(key="services.snmp.location", display_name="SNMP Location",
         description="SNMP location string.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system snmp location {value}"),
    dict(key="services.snmp.traphosts", display_name="SNMP Traphosts",
         description="SNMP traphost list.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system snmp traphost add {value}"),

    # services.time
    dict(key="services.time.ntp_servers", display_name="NTP Servers",
         description="NTP server list.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="cluster time-service ntp server create -server {value}"),
    dict(key="services.time.timezone", display_name="Timezone",
         description="Cluster timezone.", data_type="string",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="timezone -timezone {value}"),

    # services.web.management (split per web service name)
    dict(key="services.web.management.sysmgr_enabled", display_name="Web Management: System Manager",
         description="Whether the System Manager web UI is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services web modify -vserver * -name sysmgr -enabled {value}"),
    dict(key="services.web.management.saml_enabled", display_name="Web Management: SAML",
         description="Whether the SAML web service is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services web modify -vserver * -name saml -enabled {value}"),
    dict(key="services.web.management.saml_sp_enabled", display_name="Web Management: SAML SP",
         description="Whether the SAML service-provider web service is enabled.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="vserver services web modify -vserver * -name saml-sp -enabled {value}"),

    # storagepath.crypto / .recovery
    dict(key="storagepath.crypto.volume_encryption_state", display_name="Volume Encryption State",
         description=("Current volume encryption state/flag. Source sheet only gave a show/GET command - "
                      "no set command was provided, so cli_set_template is left empty pending the real "
                      "'enable encryption' command from Engineering."),
         data_type="enum", resource_level="path", applicable_namespace_types=DATA,
         cli_get_template="volume show -fields encryption-state, encrypt"),
    dict(key="storagepath.recovery.volume_delete_retention_hours", display_name="Volume Delete Retention (Hours)",
         description=("Retention window before a deleted volume is purged. NOTE: source sheet's command uses "
                      "'vserver modify' with a '-volume-delete-retention-hours' flag, which looks like it may "
                      "actually belong to a 'volume modify' command instead - worth Engineering double-checking "
                      "against a live system before relying on this template."),
         data_type="int", resource_level="path", applicable_namespace_types=DATA,
         cli_set_template="vserver modify -vserver {data_namespace_ontap_name} -type data -volume-delete-retention-hours {value}"),

    # system.node.command
    dict(key="system.node.command.cdpd_enabled", display_name="CDPD Enabled",
         description="Whether the CDP daemon option is enabled on the node.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system node run -node * -command options cdpd.enable {value}"),
    dict(key="system.node.command.lldp_enabled", display_name="LLDP Enabled",
         description="Whether the LLDP option is enabled on the node.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system node run -node * -command options lldp.enable {value}"),
    dict(key="system.node.command.ssd_latency_fail_enabled", display_name="SSD Latency-Check Fail Enabled",
         description="Whether a node fails an SSD when a latency issue occurs.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system node run -node * -command options disk.latency_check_ssd.fail_enable {value}"),
    dict(key="system.node.command.wafl_optimize_write_once", display_name="WAFL Optimize Write-Once",
         description="WAFL optimize_write_once node option.", data_type="bool",
         resource_level="cluster", applicable_namespace_types=ADMIN,
         cli_set_template="system node run -node * -command options wafl.optimize_write_once {value}"),
]

NEW_PLACEHOLDER_DOCS = [
    dict(code="{lif_name}", name="LIF Name",
         description="The name of a specific logical interface (LIF) on a vserver.",
         how_to_find="network interface show -vserver <vserver> -fields lif"),
    dict(code="{ldap_client_config_name}", name="LDAP Client Config Name",
         description="The name Engineering assigns to an LDAP client configuration when creating it.",
         how_to_find="vserver services ldap client show -vserver <vserver> -fields client-config"),
    dict(code="{ad_domain_name}", name="AD Domain Name",
         description="The Active Directory domain name used for Kerberos/ID-mapping/NFSv4 ID domain purposes.",
         how_to_find="vserver active-directory show -fields domain"),
    dict(code="{site_name}", name="Site Name",
         description="The physical/logical site name a cluster or value is scoped to.",
         how_to_find="Known from DriftLess's own Site dimension for the scope being configured."),
    dict(code="{ntp_servers}", name="NTP Servers",
         description="Comma-separated list of NTP server hostnames/IPs.",
         how_to_find="cluster time-service ntp server show"),
    dict(code="{dns_servers}", name="DNS Servers",
         description="Comma-separated list of DNS server IPs.",
         how_to_find="vserver services name-service dns show -fields name-servers"),
    dict(code="{dns_suffixes}", name="DNS Suffixes",
         description="Comma-separated list of DNS search domains/suffixes.",
         how_to_find="vserver services name-service dns show -fields domains"),
    dict(code="{syslog_server}", name="Syslog Server",
         description="Hostname of the syslog/log-forwarding destination.",
         how_to_find="cluster log-forwarding show / event notification destination show"),
]


def load() -> None:
    db = SessionLocal()
    try:
        ontap = db.query(Product).filter_by(name="NetApp ONTAP").first()
        if ontap is None:
            raise RuntimeError("NetApp ONTAP product not found - run seed.py first")

        created, skipped = [], []
        for s in SETTINGS:
            existing = db.query(ConfigSetting).filter_by(product_id=ontap.id, key=s["key"]).first()
            if existing:
                skipped.append(s["key"])
                continue
            db.add(ConfigSetting(product_id=ontap.id, **s))
            created.append(s["key"])
        db.flush()

        docs_created, docs_skipped = [], []
        for d in NEW_PLACEHOLDER_DOCS:
            existing = db.query(PlaceholderDoc).filter_by(code=d["code"]).first()
            if existing:
                docs_skipped.append(d["code"])
                continue
            db.add(PlaceholderDoc(**d))
            docs_created.append(d["code"])

        db.commit()
        print(f"Settings created: {len(created)}")
        for k in created:
            print(f"  + {k}")
        if skipped:
            print(f"Settings skipped (already existed): {len(skipped)}")
            for k in skipped:
                print(f"  = {k}")
        print(f"Placeholder docs created: {len(docs_created)} {docs_created}")
        if docs_skipped:
            print(f"Placeholder docs skipped (already existed): {docs_skipped}")
    finally:
        db.close()


if __name__ == "__main__":
    load()
