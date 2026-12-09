"""Workstation decisions require an unchanged unconfirmed trigger and keep evidence."""

import json
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest

from custom_components.wake_word_collector.const import CONF_ALLOW_CONSENSUS_POSITIVE, CONF_ALLOW_CONSENSUS_REVIEW

from .test_collect import speech, wav_bytes
from .test_integration import TOKEN, entry  # noqa: F401


@pytest.fixture
async def consensus_entry(hass, entry):  # noqa: F811
    with patch.object(hass.config_entries, "async_reload", AsyncMock(return_value=True)):
        hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_ALLOW_CONSENSUS_REVIEW: True})
        await hass.async_block_till_done()
    return entry


async def test_consensus_sha_guard_and_recoverable_negative(consensus_entry, hass_client_no_auth):
    collector = consensus_entry.runtime_data
    [record] = await collector.async_add("bath", "", wav_bytes(speech(3)), "trigger")
    url = "/api/wake_word_collector/export/hey_nova/review/triggers/bath/" + record["filename"]
    payload = {
        "decision": "negative",
        "sha256": record["sha256"],
        "review_id": "test_run",
        "teacher_hashes": ["a" * 64],
        "reason": "known_negative_teacher_stt_consensus",
    }
    client = await hass_client_no_auth()
    headers = {"X-Wakeword-Token": TOKEN}
    assert (await client.post(url, json=payload)).status == 401
    assert (await client.post(url, json={**payload, "decision": "accept"}, headers=headers)).status == 400
    assert (await client.post(url, json={**payload, "sha256": "0" * 64}, headers=headers)).status == 409
    assert (await collector.async_list())[0]["category"] == "triggers"
    response = await client.post(url, json=payload, headers=headers)
    assert response.status == 200 and "no-store" in response.headers["Cache-Control"]
    result = await response.json()
    assert result["category"] == "negatives" and result["sha256"] == record["sha256"]
    assert (await client.post(url, json=payload, headers=headers)).status == 409
    [item] = await collector.async_list()
    assert item["auto_negative"] is True
    evidence = json.loads((collector.store.root / "analysis_decisions.jsonl").read_text().splitlines()[0])
    assert evidence["evidence"]["review_id"] == "test_run"
    # Owner can recover the clip through the ordinary review action.
    await collector.async_review("negatives", "bath", record["filename"], "accept")
    assert (await collector.async_list())[0]["category"] == "candidates"


@pytest.mark.parametrize(
    "change",
    [
        {"sha256": []},
        {"teacher_hashes": []},
        {"teacher_hashes": [[]]},
        {"review_id": "../secret"},
        {"reason": "unspecified"},
    ],
)
async def test_invalid_consensus_cannot_change_labels(consensus_entry, hass_client_no_auth, change):
    collector = consensus_entry.runtime_data
    [record] = await collector.async_add("bath", "", wav_bytes(speech(3)), "trigger")
    url = "/api/wake_word_collector/export/hey_nova/review/triggers/bath/" + record["filename"]
    payload = {
        "decision": "negative",
        "sha256": record["sha256"],
        "review_id": "test_run",
        "teacher_hashes": ["a" * 64],
        "reason": "known_negative_teacher_stt_consensus",
        **change,
    }
    client = await hass_client_no_auth()
    assert (await client.post(url, json=payload, headers={"X-Wakeword-Token": TOKEN})).status == 400
    assert (await collector.async_list())[0]["category"] == "triggers"


async def test_no_wake_word_consensus_is_recorded_with_its_own_reason(consensus_entry, hass_client_no_auth):
    collector = consensus_entry.runtime_data
    [record] = await collector.async_add("bath", "", wav_bytes(speech(3)), "trigger")
    url = "/api/wake_word_collector/export/hey_nova/review/triggers/bath/" + record["filename"]
    payload = {
        "decision": "negative",
        "sha256": record["sha256"],
        "review_id": "nightly_run",
        "teacher_hashes": ["a" * 64],
        "reason": "no_wake_word_teacher_stt_consensus",
    }
    client = await hass_client_no_auth()
    response = await client.post(url, json=payload, headers={"X-Wakeword-Token": TOKEN})
    assert response.status == 200 and (await response.json())["category"] == "negatives"
    [item] = await collector.async_list()
    assert item["category"] == "negatives" and item["auto_negative"] is True
    evidence = json.loads((collector.store.root / "analysis_decisions.jsonl").read_text().splitlines()[0])
    assert evidence["evidence"]["reason"] == "no_wake_word_teacher_stt_consensus"


async def test_default_option_never_grants_consensus_write_access(entry, hass_client_no_auth):  # noqa: F811
    collector = entry.runtime_data
    [record] = await collector.async_add("bath", "", wav_bytes(speech(3)), "trigger")
    client = await hass_client_no_auth()
    url = "/api/wake_word_collector/export/hey_nova/review/triggers/bath/" + record["filename"]
    response = await client.post(url, json={"decision": "negative"}, headers={"X-Wakeword-Token": TOKEN})
    assert response.status == 403
    assert (await collector.async_list())[0]["category"] == "triggers"


def _accept(record):
    return {
        "decision": "accept",
        "sha256": record["sha256"],
        "review_id": "nightly_run",
        "teacher_hashes": ["a" * 64],
        "reason": "wake_word_teacher_stt_consensus",
        "window": {"start_ms": 500, "end_ms": 1500},
    }


async def test_positive_consensus_needs_its_own_option(consensus_entry, hass, hass_client_no_auth):
    collector = consensus_entry.runtime_data
    [record] = await collector.async_add("bath", "", wav_bytes(speech(3)), "trigger")
    url = "/api/wake_word_collector/export/hey_nova/review/triggers/bath/" + record["filename"]
    client = await hass_client_no_auth()
    headers = {"X-Wakeword-Token": TOKEN}
    # The negative option alone never lets the trainer add positives.
    assert (await client.post(url, json=_accept(record), headers=headers)).status == 403
    with patch.object(hass.config_entries, "async_reload", AsyncMock(return_value=True)):
        hass.config_entries.async_update_entry(
            consensus_entry, options={**consensus_entry.options, CONF_ALLOW_CONSENSUS_POSITIVE: True}
        )
        await hass.async_block_till_done()
    # A negative reason cannot carry an accept, nor the positive reason a negative.
    wrong = {**_accept(record), "reason": "no_wake_word_teacher_stt_consensus"}
    assert (await client.post(url, json=wrong, headers=headers)).status == 400
    wrong = {**_accept(record), "decision": "negative"}
    assert (await client.post(url, json=wrong, headers=headers)).status == 400
    # A negative never carries a window to cut.
    wrong = {**_accept(record), "decision": "negative", "reason": "no_wake_word_teacher_stt_consensus"}
    assert (await client.post(url, json=wrong, headers=headers)).status == 400
    assert (await client.post(url, json={**_accept(record), "sha256": "0" * 64}, headers=headers)).status == 409
    # Without a valid window nothing is accepted: the clip would keep its noise.
    for window in (None, {"start_ms": 900, "end_ms": 900}, {"start_ms": "0", "end_ms": 900}, {"end_ms": 900}):
        broken = {**_accept(record), "window": window}
        assert (await client.post(url, json=broken, headers=headers)).status == 400
    assert (await collector.async_list())[0]["category"] == "triggers"
    response = await client.post(url, json=_accept(record), headers=headers)
    assert response.status == 200
    answer = await response.json()
    assert answer["category"] == "candidates" and answer["source_sha256"] == record["sha256"]
    assert answer["sha256"] != record["sha256"]  # the accepted clip is the cut one
    [item] = await collector.async_list()
    assert item["category"] == "candidates" and item["auto_positive"] is True and item["auto_negative"] is False
    assert item["duration_ms"] == 1000  # cut to the window
    evidence = json.loads((collector.store.root / "analysis_decisions.jsonl").read_text().splitlines()[0])
    assert evidence["decision"] == "accept" and evidence["evidence"]["window"] == {"start_ms": 500, "end_ms": 1500}
    assert evidence["evidence"]["source_sha256"] == record["sha256"]
    assert evidence["evidence"]["reason"] == "wake_word_teacher_stt_consensus"
    assert Path(evidence["evidence"]["backup"]).is_file()  # the uncut original stays
    # Recoverable through the ordinary review action.
    await collector.async_review("candidates", "bath", record["filename"], "negative")
    assert (await collector.async_list())[0]["category"] == "negatives"


async def test_positive_option_alone_never_allows_negatives(entry, hass, hass_client_no_auth):  # noqa: F811
    with patch.object(hass.config_entries, "async_reload", AsyncMock(return_value=True)):
        hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_ALLOW_CONSENSUS_POSITIVE: True})
        await hass.async_block_till_done()
    collector = entry.runtime_data
    [record] = await collector.async_add("bath", "", wav_bytes(speech(3)), "trigger")
    url = "/api/wake_word_collector/export/hey_nova/review/triggers/bath/" + record["filename"]
    client = await hass_client_no_auth()
    negative = {**_accept(record), "decision": "negative", "reason": "no_wake_word_teacher_stt_consensus"}
    negative.pop("window")
    response = await client.post(url, json=negative, headers={"X-Wakeword-Token": TOKEN})
    assert response.status == 403
    assert (await collector.async_list())[0]["category"] == "triggers"
