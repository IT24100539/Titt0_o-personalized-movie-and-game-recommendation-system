"""
Flask ML recommendation engine using collaborative filtering (SVD++).

Endpoints:
  GET  /recommend/<user_id>?type=movie|game  — top-10 item recommendations
  POST /retrain                                 — reload u.data, retrain, persist weights
  GET  /health                                  — service status
"""

import os
import pickle
import threading
from collections import defaultdict

from flask import Flask, jsonify, request
from surprise import Dataset, Reader, SVDpp

APP_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(APP_DIR, 'ml-100k', 'u.data')
MODEL_PATH = os.path.join(APP_DIR, 'model_weights.pkl')

app = Flask(__name__)

model = None
trainset = None
item_popularity = []
retrain_lock = threading.Lock()


def save_model_weights():
    """Persist trained model and metadata to disk."""
    payload = {
        'model': model,
        'item_popularity': item_popularity,
        'n_users': trainset.n_users,
        'n_items': trainset.n_items,
        'n_ratings': trainset.n_ratings,
    }
    with open(MODEL_PATH, 'wb') as f:
        pickle.dump(payload, f)


def load_model_weights():
    """Load persisted weights if available (trainset is always rebuilt from u.data)."""
    global item_popularity

    if not os.path.exists(MODEL_PATH):
        return False

    with open(MODEL_PATH, 'rb') as f:
        payload = pickle.load(f)

    globals()['model'] = payload['model']
    item_popularity = payload.get('item_popularity', [])
    return True


def load_and_train():
    """Load ratings from u.data and fit an SVD++ collaborative-filtering model."""
    global model, trainset, item_popularity

    if not os.path.exists(DATA_PATH):
        raise FileNotFoundError(f'Ratings file not found: {DATA_PATH}')

    reader = Reader(rating_scale=(1, 5), sep='\t')
    data = Dataset.load_from_file(DATA_PATH, reader=reader)
    trainset = data.build_full_trainset()

    model = SVDpp(n_factors=50, n_epochs=20, lr_all=0.007, reg_all=0.02, random_state=42)
    model.fit(trainset)

    counts = defaultdict(int)
    for _, item_id, _ in trainset.all_ratings():
        counts[item_id] += 1
    item_popularity = sorted(counts.keys(), key=lambda i: counts[i], reverse=True)

    save_model_weights()


def _user_rated_items(user_id):
    inner_uid = trainset.to_inner_uid(str(user_id))
    if inner_uid is None:
        return set()
    return {trainset.to_raw_iid(iid) for iid, _ in trainset.ur[inner_uid]}


def get_recommendations(user_id, n=10):
    """Return top-n predicted items the user has not yet rated."""
    rated = _user_rated_items(user_id)

    if trainset.knows_user(str(user_id)):
        predictions = []
        for inner_iid in trainset.all_items():
            raw_iid = trainset.to_raw_iid(inner_iid)
            if raw_iid in rated:
                continue
            est = model.predict(str(user_id), raw_iid).est
            predictions.append((raw_iid, est))
        predictions.sort(key=lambda x: x[1], reverse=True)
        top = [iid for iid, _ in predictions[:n]]
    else:
        top = [iid for iid in item_popularity if iid not in rated][:n]

    return [{'movieId': str(iid)} for iid in top]


@app.route('/health')
def health():
    return jsonify({
        'status': 'ok',
        'model': 'SVD++',
        'model_loaded': model is not None,
        'weights_persisted': os.path.exists(MODEL_PATH),
        'data_path': DATA_PATH,
    })


@app.route('/recommend/<user_id>')
def recommend(user_id):
    item_type = request.args.get('type', 'movie')

    if model is None:
        return jsonify({'error': 'Model not trained yet'}), 503

    try:
        recs = get_recommendations(user_id, n=10)
        return jsonify(recs)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 500


@app.route('/retrain', methods=['POST'])
def retrain():
    """
    Reload ratings from u.data, re-run SVD++ matrix factorization,
    and persist updated recommendation weights to model_weights.pkl.
    """
    with retrain_lock:
        try:
            load_and_train()
            return jsonify({
                'status': 'success',
                'model': 'SVD++',
                'message': 'Model retrained on updated u.data and weights saved',
                'users': trainset.n_users,
                'items': trainset.n_items,
                'ratings': trainset.n_ratings,
                'weights_path': MODEL_PATH,
            })
        except Exception as exc:
            return jsonify({'status': 'error', 'error': str(exc)}), 500


if __name__ == '__main__':
    print(f'Loading ratings from {DATA_PATH}…')
    load_and_train()
    print(
        f'Model ready (SVD++) — {trainset.n_users} users, '
        f'{trainset.n_items} items, {trainset.n_ratings} ratings'
    )
    print(f'Weights saved to {MODEL_PATH}')
    app.run(host='0.0.0.0', port=8000, debug=False)
