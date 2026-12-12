from datetime import date
from decimal import Decimal as D

import pytest

from app.invoices import numbers
from app.invoices.numbers import currency_of, format_money, parse_date, parse_number, read_date_field


@pytest.mark.parametrize("text, value", [
    ("1,234.56", D("1234.56")), ("$1,234.56", D("1234.56")), ("1.234,56 €", D("1234.56")),
    ("1 234,56", D("1234.56")), ("1 234,56", D("1234.56")), ("1 234,56", D("1234.56")),
    ("£12.00", D("12.00")), ("EUR 12.00", D("12.00")), ("-12.00", D("-12.00")), ("−12.00", D("-12.00")),
    ("(21.60)", D("-21.60")), ("1,000", D("1000")), ("1.200", D("1200")), ("4,85", D("4.85")),
    ("6.0", D("6.0")), ("0.06", D("0.06")), ("0.375", D("0.375")), ("5.520,00", D("5520.00")), ("739", D("739")),
])
def test_parse_number_reads_us_and_european_formats(text, value):
    assert parse_number(text) == value


@pytest.mark.parametrize("text", ["", "abc", "$", "12.34.56,7,8", "1,23,4", "1.2.3"])
def test_parse_number_refuses_what_isnt_a_number(text):
    assert parse_number(text) is None


def test_parse_number_refuses_more_whole_digits_than_any_amount_has():
    assert parse_number("9" * 15 + ".00") == D("9" * 15 + ".00")
    assert parse_number("9" * 16 + ".00") is None
    assert parse_number("1,000,000,000,000,000.00") is None
    assert parse_number("$" + "9" * 40 + ".00") is None


@pytest.mark.parametrize("text, value", [
    ("2026-12-01", date(2026, 12, 1)), ("1 Dec 2026", date(2026, 12, 1)), ("01 December 2026", date(2026, 12, 1)),
    ("Dec 1, 2026", date(2026, 12, 1)), ("December 1, 2026", date(2026, 12, 1)), ("Dec 1 2026", date(2026, 12, 1)),
    ("01.12.2026", date(2026, 12, 1)), ("12/01/2026", date(2026, 12, 1)), ("13/11/2026", date(2026, 11, 13)),
    ("1/2/2026", date(2026, 1, 2)),
])
def test_parse_date_reads_the_supported_formats(text, value):
    assert parse_date(text) == value


@pytest.mark.parametrize("text", ["", "31/31/2026", "2026-13-01", "Dec 32, 2026", "12/01/26", "tomorrow"])
def test_parse_date_refuses_anything_else(text):
    assert parse_date(text) is None


@pytest.mark.parametrize("text, code", [
    ("$822.96", "USD"), ("1.771,00 €", "EUR"), ("EUR 12.00", "EUR"), ("£90.00", "GBP"),
    ("GBP 5", "GBP"), ("USD 3", "USD"), ("12.00", None),
])
def test_currency_of_reads_symbols_and_codes(text, code):
    assert currency_of(text) == code


@pytest.mark.parametrize("value, currency, text", [
    (D("1184.2"), "USD", "$1,184.20"), (D("7142"), "EUR", "€7,142.00"), (D("-21.6"), "USD", "-$21.60"),
    (D("90"), "GBP", "£90.00"), (D("5"), None, "5.00"), (D("5"), "CHF", "5.00 CHF"),
])
def test_format_money(value, currency, text):
    assert format_money(value, currency) == text


def test_read_date_field_notes_a_date_it_cannot_read():
    notes = []
    assert read_date_field("01.12.2026", notes) == date(2026, 12, 1) and notes == []
    assert read_date_field(None, notes) is None and notes == []
    assert read_date_field("31/31/2026", notes) is None
    assert notes == ["The date “31/31/2026” couldn't be read."]


@pytest.mark.parametrize("text, mark, value", [
    ("1.375", ".", D("1.375")), ("1.375", ",", D("1375")), ("1.375", None, D("1375")),
    ("1,375", ",", D("1.375")), ("1,375", ".", D("1375")), ("$1,234.50", ",", D("1234.50")),
])
def test_a_lone_three_decimal_number_follows_the_invoice_decimal_style(text, mark, value):
    assert parse_number(text, decimal_mark=mark) == value


@pytest.mark.parametrize("texts, mark", [
    (["Subtotal 1,234.50", "Tax 98.76"], "."),
    (["Summe 1.234,50 €", "Versand 4,90 €"], ","),
    (["Datum 31.12.2026", "Menge 1.375"], None),
    (["Total 12.50", "Gesamt 7,50"], None),
    (["Total 1234.50", "Net 2500.00"], "."),
    (["Summe 1234,50 €"], ","),
    (["Lieferdatum 03.04.", "Anlieferung 10.30 Uhr", "Gesamt 1.375 €"], None),
    (["Delivery 9.45 am", "Total 1,375"], None),
])
def test_the_decimal_mark_comes_from_the_invoice_other_amounts(texts, mark):
    assert numbers.decimal_mark_of(texts) == mark


@pytest.mark.parametrize("text, other", [
    ("03/04/2026", date(2026, 4, 3)), ("13/04/2026", None), ("04/04/2026", None), ("2026-04-03", None),
    ("3 Apr 2026", None),
])
def test_a_slashed_date_with_both_parts_twelve_or_under_could_be_another_date(text, other):
    assert numbers.ambiguous_slashed(text) == other
