class ToolError(Exception):
    """A tool failed on bad input; the message is safe to show to the user."""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message
