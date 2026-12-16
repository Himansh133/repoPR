"""Argument models for the tools. The model-facing JSON schemas are generated from these,
so the schema the model sees and the validation the backend runs cannot drift apart."""

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

MAX_PATH_CHARS = 300


class _Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchCodeArgs(_Args):
    filenames: bool = Field(
        False, strict=True, description="Match a literal substring of file paths instead of code."
    )
    query: str = Field(min_length=1, max_length=200, description="Literal text to search for.")
    path: str | None = Field(
        default=None,
        max_length=MAX_PATH_CHARS,
        description="Optional repo-relative file or folder to limit the search.",
    )


class ReadFileArgs(_Args):
    start_line: int = Field(1, ge=1, strict=True, description="First line to read (1-based).")
    end_line: int | None = Field(None, ge=1, strict=True, description="Last line, inclusive.")
    path: str = Field(
        min_length=1, max_length=MAX_PATH_CHARS, description="Repo-relative path of the file."
    )


TOOL_MODELS: dict[str, type[_Args]] = {
    "search_code": SearchCodeArgs,
    "read_file": ReadFileArgs,
}

TOOL_DESCRIPTIONS = {
    "search_code": "Search the repository for a literal string. Returns file, line and snippet.",
    "read_file": "Read up to 8000 characters. Use line ranges around search hits.",
}


def function_spec(name: str, description: str, model: type[BaseModel]) -> dict[str, Any]:
    """Build one OpenAI function-calling spec from a Pydantic model."""
    schema = model.model_json_schema()
    schema.pop("title", None)
    for prop in schema.get("properties", {}).values():
        prop.pop("title", None)
    return {
        "type": "function",
        "function": {"name": name, "description": description, "parameters": schema},
    }


def tool_specs(names: list[str]) -> list[dict[str, Any]]:
    """Return OpenAI function-calling specs for the given tool names (KeyError if unknown)."""
    return [function_spec(n, TOOL_DESCRIPTIONS[n], TOOL_MODELS[n]) for n in names]
