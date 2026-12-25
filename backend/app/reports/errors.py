class ReportError(Exception):
    """A failure the report worker knows how to explain.

    `message` is shown to the END USER (stored in inspection_reports.error_message):
    no paths, keys, hostnames or stack traces.
    """

    def __init__(self, code: str, message: str, retryable: bool = False):
        super().__init__(f"{code}: {message}")
        self.code = code
        self.message = message
        self.retryable = retryable
