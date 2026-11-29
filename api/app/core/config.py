from pathlib import Path
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

API_DIR = Path(__file__).resolve().parent.parent.parent
REPO_ROOT = API_DIR.parent


class Settings(BaseSettings):
    app_name: str = "DriftLess"
    database_url: str = f"sqlite:///{REPO_ROOT / 'driftless.db'}"
    secret_key: str = "dev-secret-change-me"
    # NoDecode: these are plain comma-separated strings in the environment,
    # not JSON - without it pydantic-settings tries (and fails) to json.loads
    # them before our validator below ever runs.
    admin_usernames: Annotated[list[str], NoDecode] = []
    syslog_host: str = "localhost"
    syslog_port: int = 514
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]

    model_config = SettingsConfigDict(env_prefix="DRIFTLESS_", env_file=".env", extra="ignore")

    @field_validator("admin_usernames", "cors_origins", mode="before")
    @classmethod
    def _split_csv(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


settings = Settings()
