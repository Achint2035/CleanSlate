
import re
import pandas as pd


EMAIL_PATTERN = re.compile(
    r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$"
)


def prepare_dataset(df):
    """Normalize blank text cells and return a safe copy."""
    df = df.copy()

    # Treat empty or whitespace-only cells as missing values.
    df = df.replace(r"^\s*$", pd.NA, regex=True)

    return df


def get_email_column(df):
    """Find an email column without depending on capitalization."""
    for column in df.columns:
        if str(column).strip().lower() == "email":
            return column

    return None


def is_valid_email(value):
    """Check whether an email address has a valid basic format."""
    if pd.isna(value):
        return False

    return bool(EMAIL_PATTERN.match(str(value).strip()))


def analyze_dataset(df):
    """Analyze a dataset and return its quality information."""
    df = prepare_dataset(df)

    total_rows = len(df)
    total_columns = len(df.columns)

    missing_values = {
        str(column): int(count)
        for column, count in df.isnull().sum().items()
    }

    duplicate_rows = int(df.duplicated().sum())

    invalid_emails = 0
    email_column = get_email_column(df)

    if email_column is not None:
        for email in df[email_column].dropna():
            if not is_valid_email(email):
                invalid_emails += 1

    return {
        "total_rows": int(total_rows),
        "total_columns": int(total_columns),
        "missing_values": missing_values,
        "duplicate_rows": duplicate_rows,
        "invalid_emails": int(invalid_emails)
    }


def clean_with_report(df):
    """
    Clean a dataset and return:
    1. Cleaned DataFrame
    2. Cleaning summary
    """
    df = prepare_dataset(df)

    original_rows = len(df)

    # Step 1: Remove duplicate rows.
    before_duplicates = len(df)
    df = df.drop_duplicates().copy()
    duplicates_removed = before_duplicates - len(df)

    # Step 2: Remove rows with invalid or missing email addresses.
    invalid_emails_removed = 0
    missing_emails_removed = 0

    email_column = get_email_column(df)

    if email_column is not None:
        missing_email_mask = df[email_column].isna()

        valid_email_mask = df[email_column].apply(
            is_valid_email
        )

        missing_emails_removed = int(missing_email_mask.sum())

        invalid_emails_removed = int(
            (~valid_email_mask & ~missing_email_mask).sum()
        )

        df = df[valid_email_mask].copy()

    # Step 3: Fill missing values in the remaining columns.
    filled_missing_values = {}

    for column in df.columns:
        missing_count = int(df[column].isna().sum())

        if missing_count == 0:
            continue

        # Do not invent email addresses.
        if column == email_column:
            continue

        if pd.api.types.is_numeric_dtype(df[column]):
            median_value = df[column].median()

            if pd.notna(median_value):
                df[column] = df[column].fillna(median_value)
                filled_missing_values[str(column)] = missing_count

        else:
            mode_values = df[column].mode(dropna=True)

            if not mode_values.empty:
                df[column] = df[column].fillna(mode_values.iloc[0])
                filled_missing_values[str(column)] = missing_count

    df = df.reset_index(drop=True)

    summary = {
        "original_rows": int(original_rows),
        "cleaned_rows": int(len(df)),
        "duplicates_removed": int(duplicates_removed),
        "invalid_emails_removed": int(invalid_emails_removed),
        "missing_emails_removed": int(missing_emails_removed),
        "missing_values_filled": filled_missing_values,
        "rows_removed": int(original_rows - len(df))
    }

    return df, summary


def clean_dataset(df):
    """Return only the cleaned DataFrame."""
    cleaned_df, _ = clean_with_report(df)
    return cleaned_df
