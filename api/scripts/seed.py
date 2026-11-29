"""Idempotent seed data matching the examples in _ideas.txt.

Run with: ../.venv/Scripts/python.exe scripts/seed.py
"""

from app.core.db import SessionLocal
from app.models.catalog import Environment, Product, ProductVersion, Region, UseCase
from app.models.config_setting import ConfigSetting
from app.models.config_value import ConfigValue

REGIONS = [
    ("NAMR", "North America"),
    ("SAMR", "South America"),
    ("EMEA", "Europe, Middle East & Africa"),
    ("APAC", "Asia Pacific"),
    ("SWISS", "Switzerland"),
    ("LATAM", "Latin America"),
    ("CARD_SVCS", "Card Services"),
]

USE_CASES = [
    ("UserFile", "User File Services"),
    ("AppFile", "Application File Services"),
    ("AppLite", "Lightweight Application File Services"),
    ("Vault", "Vault / Archive"),
]

ENVIRONMENTS = [
    ("PRD", "Production"),
    ("UAT", "UAT / Test / Dev"),
]

PRODUCTS = {
    "ONTAP": ("NetApp ONTAP", ["9.13.1", "9.14.1", "9.15.1"]),
    "ONEFS": ("Dell OneFS (PowerScale)", ["9.5.0.0", "9.7.0.0", "9.8.0.0"]),
}

# REST field names/paths for ONTAP 9.10 verified against
# docs/NetApp_ONTAP_9.10.0_swagger.yaml; CLI commands are illustrative.
# Covers all five resource levels.
ONTAP_CONFIG_SETTINGS = [
    {
        "key": "namespace.nfs.service.enabled",
        "display_name": "NFS Service Admin State",
        "description": "Whether the NFS protocol service is administratively enabled on the namespace.",
        "data_type": "bool",
        "resource_level": "namespace",
        "api_get_template": {"method": "GET", "path": "/api/protocols/nfs/services/{file_namespace}"},
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/protocols/nfs/services/{file_namespace}",
            "body": {"enabled": "{value}"},
        },
        "cli_get_template": "vserver nfs show -vserver {file_namespace}",
        "cli_set_template": "vserver nfs modify -vserver {file_namespace} -enabled {value}",
        "external_control_policy_id": "CP-STG-0010",
        "external_config_setting_id": "CS-ONTAP-0100",
    },
    {
        "key": "namespace.cifs.service.enabled",
        "display_name": "SMB/CIFS Service Admin State",
        "description": "Whether the SMB/CIFS protocol service is administratively enabled on the namespace.",
        "data_type": "bool",
        "resource_level": "namespace",
        "api_get_template": {"method": "GET", "path": "/api/protocols/cifs/services/{file_namespace}"},
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/protocols/cifs/services/{file_namespace}",
            "body": {"enabled": "{value}"},
        },
        "cli_get_template": "vserver cifs show -vserver {file_namespace}",
        "cli_set_template": "vserver cifs modify -vserver {file_namespace} -status-admin {value}",
        "external_control_policy_id": "CP-STG-0011",
        "external_config_setting_id": "CS-ONTAP-0101",
    },
    {
        "key": "cluster.security.login_banner_text",
        "display_name": "Login Banner Text",
        "description": (
            "Text shown at login. Verified live against an ONTAP 9.10 simulator: GET works filtered "
            "by scope with no lookup needed, but the record's own UUID (NOT the cluster's UUID - they "
            "are different objects) is required to PATCH it, so a real caller must GET first to find "
            "that UUID before it can set this. {login_message_uuid} is deliberately not one of the "
            "standard placeholders - resolving api_set_template for this setting will correctly report "
            "a render_error rather than pretend a single templated call can cover a two-step operation."
        ),
        "data_type": "string",
        "resource_level": "cluster",
        "api_get_template": {"method": "GET", "path": "/api/security/login/messages?scope=cluster&fields=banner"},
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/security/login/messages/{login_message_uuid}",
            "body": {"banner": "{value}"},
        },
        "cli_get_template": "security login banner show",
        "cli_set_template": 'security login banner modify -message "{value}"',
        "external_control_policy_id": "CP-COMP-0088",
        "external_config_setting_id": "CS-ONTAP-0400",
    },
    {
        "key": "cluster.options.legacy_flag",
        "display_name": "Legacy Cluster Option Flag",
        "description": (
            "Illustrative/unverified placeholder for the class of legacy `options`-style cluster "
            "settings that predate the REST API and have no REST equivalent - kept to exercise the "
            "has_api=false (CLI-only) filter now that the login banner setting has a real REST path."
        ),
        "data_type": "bool",
        "resource_level": "cluster",
        "cli_get_template": "options -option-name legacy-flag",
        "cli_set_template": "options -option-name legacy-flag -option-value {value}",
        "external_control_policy_id": "CP-COMP-0089",
        "external_config_setting_id": "CS-ONTAP-0401",
    },
    {
        "key": "storagepool.encryption.enabled",
        "display_name": "Aggregate Encryption Enabled",
        "description": "Whether software aggregate encryption is enabled on the storage pool.",
        "data_type": "bool",
        "resource_level": "storage_pool",
        "api_get_template": {"method": "GET", "path": "/api/storage/aggregates/{file_storage_pool}"},
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/storage/aggregates/{file_storage_pool}",
            "body": {"data_encryption": {"software_encryption_enabled": "{value}"}},
        },
        "cli_get_template": "storage aggregate show -aggregate {file_storage_pool} -fields encrypt-with-aggr-key",
        "cli_set_template": "storage aggregate modify -aggregate {file_storage_pool} -encrypt-with-aggr-key {value}",
        "external_control_policy_id": "CP-SEC-0020",
        "external_config_setting_id": "CS-ONTAP-0220",
    },
    {
        "key": "path.snapshot.autodelete_enabled",
        "display_name": "Snapshot Autodelete Enabled",
        "description": "Whether snapshot autodelete is enabled on the volume/path to reclaim space.",
        "data_type": "bool",
        "resource_level": "path",
        "api_get_template": {
            "method": "GET",
            "path": "/api/storage/volumes/{file_path}?fields=space.snapshot.autodelete_enabled",
        },
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/storage/volumes/{file_path}",
            "body": {"space": {"snapshot": {"autodelete_enabled": "{value}"}}},
        },
        "cli_get_template": "volume show -volume {file_path} -fields space.snapshot_autodelete.enabled",
        "cli_set_template": "volume snapshot autodelete modify -volume {file_path} -enabled {value}",
        "external_control_policy_id": "CP-STG-0042",
        "external_config_setting_id": "CS-ONTAP-0105",
    },
    {
        "key": "path.autosize.max_percent",
        "display_name": "Volume Autosize Max Grow Threshold (%)",
        "description": (
            "Percent-of-capacity autogrow ceiling (autosize.grow_threshold) - distinct from "
            "autosize.maximum, which is an absolute byte-size cap, not a percentage."
        ),
        "data_type": "int",
        "resource_level": "path",
        "api_get_template": {"method": "GET", "path": "/api/storage/volumes/{file_path}?fields=autosize"},
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/storage/volumes/{file_path}",
            "body": {"autosize": {"mode": "grow", "grow_threshold": "{value}"}},
        },
        "cli_get_template": "volume autosize show -volume {file_path}",
        "cli_set_template": "volume autosize -volume {file_path} -maximum-size {value}% -mode grow",
        "external_control_policy_id": "CP-STG-0055",
        "external_config_setting_id": "CS-ONTAP-0144",
    },
    {
        "key": "share_export.nfs.default_rule_access",
        "display_name": "NFS Export Policy Default Rule Access",
        "description": "Default read/write access rule applied by the NFS export.",
        "data_type": "enum",
        "resource_level": "share_export",
        "api_get_template": {
            "method": "GET",
            "path": "/api/protocols/nfs/export-policies/{file_share_export_name}/rules",
        },
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/protocols/nfs/export-policies/{file_share_export_name}/rules/1",
            "body": {"ro_rule": ["{value}"], "rw_rule": ["{value}"]},
        },
        "cli_get_template": "export-policy rule show -vserver {file_namespace} -policyname {file_share_export_name}",
        "cli_set_template": (
            "export-policy rule modify -vserver {file_namespace} -policyname {file_share_export_name} "
            "-ruleindex 1 -rorule {value} -rwrule {value}"
        ),
        "external_control_policy_id": "CP-STG-0019",
        "external_config_setting_id": "CS-ONTAP-0211",
    },
    {
        "key": "share_export.cifs.encryption_required",
        "display_name": "SMB Share Encryption Required",
        "description": "Whether SMB encryption is required on the share/export.",
        "data_type": "bool",
        "resource_level": "share_export",
        "api_get_template": {
            "method": "GET",
            "path": "/api/protocols/cifs/shares/{file_namespace}/{file_share_export_name}",
        },
        "api_set_template": {
            "method": "PATCH",
            "path": "/api/protocols/cifs/shares/{file_namespace}/{file_share_export_name}",
            "body": {"encryption": "{value}"},
        },
        "cli_get_template": (
            "cifs share show -vserver {file_namespace} -share-name {file_share_export_name} -fields encrypt-data"
        ),
        "cli_set_template": (
            "cifs share properties add -vserver {file_namespace} -share-name {file_share_export_name} "
            "-share-properties encrypt_data"
        ),
        "external_control_policy_id": "CP-SEC-0007",
        "external_config_setting_id": "CS-ONTAP-0330",
    },
]


def _get_or_create_coded(db, model, code: str, name: str):
    existing = db.query(model).filter_by(code=code).first()
    if existing:
        return existing
    item = model(code=code, name=name)
    db.add(item)
    db.flush()
    return item


def seed() -> None:
    db = SessionLocal()
    try:
        for code, name in REGIONS:
            _get_or_create_coded(db, Region, code, name)
        for code, name in USE_CASES:
            _get_or_create_coded(db, UseCase, code, name)
        for code, name in ENVIRONMENTS:
            _get_or_create_coded(db, Environment, code, name)
        products_by_code = {}
        for code, (name, versions) in PRODUCTS.items():
            product = _get_or_create_coded(db, Product, code, name)
            products_by_code[code] = product
            for version in versions:
                exists = (
                    db.query(ProductVersion)
                    .filter_by(product_id=product.id, version=version)
                    .first()
                )
                if not exists:
                    db.add(ProductVersion(product_id=product.id, version=version))
        db.flush()

        ontap = products_by_code["ONTAP"]
        settings_by_key = {}
        for setting in ONTAP_CONFIG_SETTINGS:
            existing = (
                db.query(ConfigSetting)
                .filter_by(product_id=ontap.id, key=setting["key"])
                .first()
            )
            if not existing:
                existing = ConfigSetting(product_id=ontap.id, **setting)
                db.add(existing)
                db.flush()
            settings_by_key[setting["key"]] = existing

        # Global default (every scope dimension null): new data namespaces
        # come up with NFS and SMB off until a UseCase/Pattern overrides it
        # at a more specific scope. Demonstrates the layered-default model
        # from _ideas.txt directly.
        for key in ("namespace.nfs.service.enabled", "namespace.cifs.service.enabled"):
            setting = settings_by_key[key]
            exists = (
                db.query(ConfigValue)
                .filter_by(
                    setting_id=setting.id,
                    region_id=None,
                    site_id=None,
                    usecase_id=None,
                    product_version_id=None,
                    environment_id=None,
                )
                .first()
            )
            if not exists:
                db.add(
                    ConfigValue(
                        setting_id=setting.id,
                        value=False,
                        notes="Global default: new data namespaces come up with this protocol off.",
                        created_by="seed-script",
                    )
                )

        db.commit()
        print("Seed complete.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
