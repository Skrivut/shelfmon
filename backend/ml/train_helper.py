"""Train the shopping helper on data/helper_questions.csv and show how well it does.

Run from the backend folder:
    python -m ml.train_helper
    python -m ml.train_helper "Is 42 pesos okay for Argentina 150g?"    (also tries one question)

To teach it more, add rows to data/helper_questions.csv. For a new topic, add at least 5 questions and
write its answer in data/helper_answers.csv. The app learns the changes by itself when you save.
"""

from __future__ import annotations

import sys
from collections import Counter

from sklearn.metrics import accuracy_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict

from ml.helper_model import TEST_PATH, load_questions, new_model, question_words, read_question, understand
from services.helper import DATA_TOPICS, load_answers

FOLDS = 5


def problems(questions: list[dict[str, str]]) -> list[str]:
    """Mistakes in the two files that would confuse the helper."""
    counts = Counter(q["topic"] for q in questions)
    answered = set(DATA_TOPICS) | set(load_answers())
    found = [f'"{t}" has no answer in helper_answers.csv.' for t in counts if t not in answered]
    found += [f'"{t}" has an answer but no example questions.' for t in answered if t not in counts]
    found += [f'"{t}" has only {n} questions. Add at least {FOLDS}.' for t, n in counts.items() if n < FOLDS]
    seen = {q["question"].lower() for q in questions}
    found += [f'"{q["question"]}" is in the final test, so it can\'t be used for training.' for q in load_questions(TEST_PATH) if q["question"].lower() in seen]
    topics: dict[str, set[str]] = {}
    for q in questions:
        topics.setdefault(q["question"].lower(), set()).add(q["topic"])
    return found + [f'"{text}" is listed under more than one topic.' for text, t in topics.items() if len(t) > 1]


def score(questions: list[dict[str, str]]) -> tuple[float, list[tuple[str, str, str]]]:
    """Each question is answered by a model that never saw it."""
    ordinary = question_words(questions)
    texts = [read_question(q["question"], ordinary).masked for q in questions]
    topics = [q["topic"] for q in questions]
    guesses = cross_val_predict(new_model(), texts, topics, cv=StratifiedKFold(FOLDS, shuffle=True, random_state=42))
    missed = [(q["question"], q["topic"], str(g)) for q, g in zip(questions, guesses) if g != q["topic"]]
    return accuracy_score(topics, guesses), missed


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    questions = load_questions()
    print(f"Learning from {len(questions)} questions in {len({q['topic'] for q in questions})} topics.")
    found = problems(questions)
    if found:
        print("\nPlease fix these first:\n" + "\n".join(f"  - {p}" for p in found))
        return 1
    accuracy, missed = score(questions)
    print(f"Practice score: {accuracy:.0%} of the questions were matched to the right topic while hidden from training.")
    test = load_questions(TEST_PATH)
    results = [(understand(q["question"])[0], q["topic"]) for q in test]
    right, unsure = sum(guess == topic for guess, topic in results), sum(guess is None for guess, _ in results)
    print(f"Final test: {right} of {len(test)} new questions right ({right / len(test):.0%}), {unsure} \"not sure\", {len(test) - right - unsure} wrong.")
    if missed:
        print("\nMost useful to improve (add more questions like these):")
        for text, topic, guess in missed[:10]:
            print(f'  - "{text}" is {topic}, but it guessed {guess}')
    for text in sys.argv[1:]:
        topic, chance, question = understand(text)
        print(f'\n"{text}"\n  Topic: {topic or "not sure"} ({chance:.0%} sure)')
        print(f"  Product words: {question.product_words}, size: {question.size or '-'}, price: {question.amount or '-'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
