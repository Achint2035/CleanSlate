
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from io import BytesIO
import json
import pandas as pd

from cleaner import (
    analyze_dataset,
    clean_dataset,
    clean_with_report
)


app = FastAPI(
    title="CleanSlate API",
    description=(
        "Intelligent Data Cleaning, Validation "
        "and Analytics Platform"
    ),
    version="1.0.0"
)

# Allow the React development server to communicate with this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_FILE_SIZE = 25 * 1024 * 1024


def read_dataset(filename, content):
    """Read supported CSV or Excel files into a DataFrame."""

    if not filename:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file has no filename."
        )

    filename = filename.lower()

    if filename.endswith(".csv"):
        try:
            df = pd.read_csv(
                BytesIO(content),
                encoding="utf-8-sig"
            )
        except UnicodeDecodeError:
            try:
                df = pd.read_csv(
                    BytesIO(content),
                    encoding="latin-1"
                )
            except Exception as error:
                raise HTTPException(
                    status_code=400,
                    detail=f"Could not read CSV file: {str(error)}"
                )

    elif filename.endswith((".xlsx", ".xls")):
        try:
            df = pd.read_excel(BytesIO(content))
        except Exception as error:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Could not read Excel file. "
                    f"Please check the file format. {str(error)}"
                )
            )

    else:
        raise HTTPException(
            status_code=400,
            detail="Only CSV, XLSX and XLS files are supported."
        )

    if len(df.columns) == 0:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file has no columns."
        )

    return df


async def load_uploaded_dataset(file):
    """Validate and load an uploaded dataset."""

    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty."
        )

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="File is too large. Maximum supported size is 25 MB."
        )

    df = read_dataset(file.filename, content)

    return df


@app.get("/")
def home():
    return {
        "message": "Welcome to CleanSlate!",
        "status": "Running",
        "version": "1.0.0"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "project": "CleanSlate",
        "engine": "Python FastAPI"
    }


@app.post("/analyze")
async def analyze_file(file: UploadFile = File(...)):
    """Analyze a CSV or Excel dataset."""

    try:
        df = await load_uploaded_dataset(file)

        analysis = analyze_dataset(df)

        return {
            "filename": file.filename,
            "analysis": analysis
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail=f"Analysis failed: {str(error)}"
        )


@app.post("/compare")
async def compare_dataset(file: UploadFile = File(...)):
    """Compare the original dataset with its cleaned version."""

    try:
        original_df = await load_uploaded_dataset(file)

        before = analyze_dataset(original_df)

        cleaned_df, cleaning_summary = clean_with_report(
            original_df
        )

        after = analyze_dataset(cleaned_df)

        return {
            "filename": file.filename,
            "before": before,
            "after": after,
            "rows_removed": len(original_df) - len(cleaned_df),
            "rows_remaining": len(cleaned_df),
            "rows_before": len(original_df),
            "cleaning_summary": cleaning_summary
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail=f"Comparison failed: {str(error)}"
        )


@app.post("/clean")
async def clean_file(file: UploadFile = File(...)):
    """Clean a dataset and return the cleaned CSV file."""

    try:
        original_df = await load_uploaded_dataset(file)

        cleaned_df, cleaning_summary = clean_with_report(
            original_df
        )

        output = BytesIO()

        cleaned_df.to_csv(
            output,
            index=False,
            encoding="utf-8-sig"
        )

        output.seek(0)

        return StreamingResponse(
            output,
            media_type="text/csv",
            headers={
                "Content-Disposition": (
                    'attachment; filename="cleanslate_cleaned.csv"'
                ),
                "X-Original-Rows": str(len(original_df)),
                "X-Cleaned-Rows": str(len(cleaned_df)),
                "X-Cleaning-Summary": json.dumps(cleaning_summary)
            }
        )

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail=f"Cleaning failed: {str(error)}"
        )
